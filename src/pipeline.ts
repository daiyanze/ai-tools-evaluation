/**
 * The daily scan as independent batches plus a few merge steps (scripts/scan.ts runs the batches
 * 6 at a time; each batch writes its result as a part file under tmp/ that the next merge reads).
 *
 *   start ─┬─ shards batches ── diff ── details batches ─┬─ terms ── check batches ── report ── finish
 *          └─ sweep batches ─────────────────────────────┘
 */
import { SCAN, WATCH_TERMS, seedQueries } from "./config";
import { blobs, parseItems, shardIds, shardUrls } from "./cws";
import { entrants, stat } from "./check";
import { COLS, judgeAll } from "./judge";
import { find, grams } from "./terms";
import { getJson, putJson, type Store } from "./store";
import type { Candidate, DayData, DayMeta, Item, Stat, TermIndex } from "./types";

export type FetchText = (url: string) => Promise<string>;
export type Kind = "shards" | "details" | "sweep" | "check";
export interface Job {
  run: string;
  day: string;
  kind: Kind;
  k: number;
  urls?: string[];
}
interface Part<T> {
  ok: boolean;
  errors: number;
  data: T;
}
export interface Ctx {
  store: Store;
  fetchText: FetchText;
  base: string;
  day: string;
  run: string;
}

/** Today in Tokyo (the scan runs at 07:30 JST, which is still yesterday in UTC). */
export const today = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
export const batches = (n: number, size: number) => Math.ceil(n / size);
const tmp = (c: { run: string }, ...p: (string | number)[]) => ["tmp", c.run, ...p].join("/");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const SLIM = (x: Item): Item => ({ id: x.id, name: x.name, users: x.users, cat: x.cat, site: x.site, created: x.created, rating: x.rating, nr: x.nr });

/** First error seen in this process, kept so the log can say why fetches failed. */
export const firstError: { msg?: string } = {};

/**
 * Fetch a page, up to SCAN.retries tries, SCAN.retryDelayMs apart. `check` can reject a 200 page
 * (a block page with no store data). A 404 is final: the extension is gone.
 */
async function get(c: Ctx, url: string, check?: (html: string) => void): Promise<string> {
  let last: unknown;
  for (let t = 0; t < SCAN.retries; t++) {
    if (t) await sleep(SCAN.retryDelayMs);
    try {
      const html = await c.fetchText(url);
      check?.(html);
      return html;
    } catch (e) {
      last = e;
      if (String(e).includes("HTTP 404")) break;
    }
  }
  firstError.msg ??= String(last instanceof Error ? last.message : last);
  throw last;
}

/** Run fns with at most `limit` at once; a failure gives null. */
export async function pool<T>(fns: (() => Promise<T>)[], limit = SCAN.connections): Promise<(T | null)[]> {
  const out: (T | null)[] = new Array(fns.length).fill(null);
  let next = 0;
  const worker = async () => {
    while (next < fns.length) {
      const i = next++;
      try {
        out[i] = await fns[i]();
      } catch {
        out[i] = null;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, fns.length) }, worker));
  return out;
}


/** A store page with no data blobs is a block or captcha page, not an empty result: fail it so it is retried and counted. */
function storePage(html: string, url: string) {
  if (!blobs(html).length) {
    const title = (html.match(/<title>([^<]*)/)?.[1] ?? html.slice(0, 80)).trim();
    throw new Error(`no store data in ${url} (${html.length} bytes, "${title}")`);
  }
  return html;
}

const getPage = (c: Ctx, url: string) => get(c, url, (h) => void storePage(h, url));

const search = (c: Ctx, q: string) => getPage(c, `${c.base}/search/${encodeURIComponent(q)}?hl=en`).then(parseItems);
export const sweepQueries = () => seedQueries();

// ---------------------------------------------------------------- start and batches

export async function start(c: Ctx) {
  const shards = shardUrls(await get(c, `${c.base}/sitemap`)).map((u) => u.replace("https://chromewebstore.google.com", c.base));
  // the newest snapshot before this day, so re-running a day compares with the day before
  const prev = (await c.store.list("snap/")).map((k) => k.match(/^snap\/(\d{4}-\d{2}-\d{2})\.txt$/)?.[1]).filter((d): d is string => !!d && d < c.day).sort().pop() ?? "";
  return { shards, prev };
}

/** One batch of fetching. Writes tmp/<run>/<kind>/<k>.json and returns its size. */
export async function runJob(c: Ctx, job: Job): Promise<{ ok: boolean; errors: number; n: number }> {
  let part: Part<unknown>;
  if (job.kind === "shards") {
    const res = await pool(job.urls!.map((u) => () => get(c, u).then(shardIds)));
    const ids = res.flatMap((r) => r ?? []);
    const failed = res.filter((r) => r === null).length;
    part = { ok: failed === 0, errors: failed, data: ids };
  } else if (job.kind === "details") {
    const ids = ((await c.store.getText(tmp(c, "new.txt"))) ?? "").split("\n").filter(Boolean).slice(0, SCAN.maxNew);
    const mine = ids.slice(job.k * SCAN.detailsPerBatch, (job.k + 1) * SCAN.detailsPerBatch);
    const res = await pool(mine.map((i) => () => get(c, `${c.base}/detail/x/${i}?hl=en`).then((h) => parseItems(h).get(i) ?? null)));
    const data: Record<string, Item> = {};
    for (const v of res) if (v) data[v.id] = SLIM(v);
    part = { ok: true, errors: res.filter((r) => r === null).length, data };
  } else if (job.kind === "sweep") {
    const qs = sweepQueries().slice(job.k * SCAN.queriesPerBatch, (job.k + 1) * SCAN.queriesPerBatch);
    const res = await pool(qs.map((q) => () => search(c, q)));
    const data: Record<string, Item> = {};
    for (const m of res) for (const [i, v] of m ?? []) data[i] = SLIM(v);
    part = { ok: true, errors: res.filter((r) => r === null).length, data };
  } else {
    const qs = await getJson<string[]>(c.store, tmp(c, "qs.json"), []);
    const mine = qs.slice(job.k * SCAN.checksPerBatch, (job.k + 1) * SCAN.checksPerBatch);
    const res = await pool(mine.map((q) => () => search(c, q)));
    const now = Date.now() / 1000;
    const data: Stat[] = [];
    mine.forEach((q, i) => {
      const m = res[i];
      if (!m) return;
      const s = stat(q, [...m.values()], now);
      s.rows = s.rows.map(({ name, users, age, rel, reln, site }) => ({ name, users, age, rel, reln, site }));
      data.push(s);
    });
    part = { ok: true, errors: mine.length - data.length, data };
  }
  await putJson(c.store, tmp(c, job.kind, `${job.k}.json`), part);
  const n = Array.isArray(part.data) ? part.data.length : Object.keys(part.data as object).length;
  return { ok: part.ok, errors: part.errors, n };
}


async function readParts<T>(c: Ctx, kind: Kind, n: number): Promise<Part<T>[]> {
  const out: Part<T>[] = [];
  for (let k = 0; k < n; k++) out.push(await getJson<Part<T>>(c.store, tmp(c, kind, `${k}.json`), { ok: false, errors: 1, data: null as T }));
  return out;
}

// ---------------------------------------------------------------- merges

/** Today's sorted id list, the diff against the previous snapshot, and the new-id list for details. */
export async function diff(c: Ctx, nShardBatches: number, prev: string) {
  const parts = await readParts<string[]>(c, "shards", nShardBatches);
  if (parts.some((p) => !p.ok)) throw new Error(`sitemap: ${parts.filter((p) => !p.ok).length} batch(es) failed`);
  const cur = [...new Set(parts.flatMap((p) => p.data))].sort();
  if (cur.length < SCAN.minIds) throw new Error(`incomplete sitemap: ${cur.length} ids`);
  await c.store.putText(`snap/${c.day}.txt`, cur.join("\n"));
  let neu: string[] = [];
  let gone = 0;
  const oldText = prev ? await c.store.getText(`snap/${prev}.txt`) : null;
  if (oldText) {
    const old = new Set(oldText.split("\n"));
    neu = cur.filter((i) => !old.has(i));
    const curSet = new Set(cur);
    for (const i of old) if (i && !curSet.has(i)) gone++;
  }
  await c.store.putText(tmp(c, "new.txt"), neu.join("\n"));
  return { ids: cur.length, new: neu.length, gone };
}

const niceCat = (cat: string | null) => {
  const s = (cat || "other").split("/").pop()!.replaceAll("_", " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export async function findTerms(c: Ctx, nDetails: number, nSweep: number) {
  const fresh = new Map<string, Item>();
  for (const p of await readParts<Record<string, Item>>(c, "details", nDetails)) for (const v of Object.values(p.data ?? {})) fresh.set(v.id, v);
  const all = new Map(fresh);
  let sweepErrors = 0;
  for (const p of await readParts<Record<string, Item>>(c, "sweep", nSweep)) {
    sweepErrors += p.errors;
    for (const v of Object.values(p.data ?? {})) if (!all.has(v.id)) all.set(v.id, v);
  }
  const its = [...all.values()];
  const cand: Candidate[] = find(its, Date.now() / 1000, 45, 90, 3);
  // terms concentrated in ids that appeared since the last snapshot (3+ publishers)
  if (fresh.size) {
    const by = new Map<string, Item[]>();
    for (const x of fresh.values()) for (const g of grams(x.name)) (by.get(g) ?? by.set(g, []).get(g)!).push(x);
    const known = new Set(cand.map((t) => t.term));
    const allg = new Map<string, number>();
    for (const x of its) if (!fresh.has(x.id)) for (const g of grams(x.name)) allg.set(g, (allg.get(g) ?? 0) + 1);
    for (const [g, v] of by) {
      if (!known.has(g) && v.length >= 3 && (allg.get(g) ?? 0) <= v.length && new Set(v.map((a) => a.site || a.id)).size >= 3)
        cand.push({ term: g, n_new: v.length, n_old: allg.get(g) ?? 0, users: v.reduce((s, a) => s + (a.users ?? 0), 0),
          top: Math.max(...v.map((a) => a.users ?? 0)), first_days_ago: 1, last_days_ago: 0, examples: v.slice(0, 3).map((a) => a.name.slice(0, 60)) });
    }
  }
  // every new extension with its details, for the data repository and D1
  const iso = (t: number | null) => (t ? new Date(t * 1000).toISOString().slice(0, 10) : "");
  await c.store.putText(`runs/${c.day}/new.csv`, csv([["id", "name", "users", "rating", "ratings", "category", "created", "site"],
    ...[...fresh.values()].sort((a, b) => (b.users ?? 0) - (a.users ?? 0))
      .map((x) => [x.id, x.name, x.users ?? "", x.rating ?? "", x.nr ?? "", x.cat ?? "", iso(x.created), x.site ?? ""])]), "text/csv; charset=utf-8");
  const qs = [...new Set([...cand.slice(0, SCAN.maxTerms).map((t) => t.term), ...WATCH_TERMS])];
  await putJson(c.store, tmp(c, "qs.json"), qs);
  const cats = new Map<string, number>();
  for (const x of fresh.values()) cats.set(niceCat(x.cat), (cats.get(niceCat(x.cat)) ?? 0) + 1);
  return { terms: qs.length, items: all.size, fresh: fresh.size, sweepErrors,
    cats: [...cats].sort((a, b) => b[1] - a[1]).slice(0, 12) as [string, number][] };
}

// ---------------------------------------------------------------- report

const csvCell = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};
const csv = (rows: unknown[][]) => rows.map((r) => r.map(csvCell).join(",")).join("\n") + "\n";

export async function report(c: Ctx, nCheck: number, base: Omit<DayMeta, "checked" | "go" | "watch" | "skip" | "top" | "checkErrors">, cats: [string, number][]) {
  const parts = await readParts<Stat[]>(c, "check", nCheck);
  const out = parts.flatMap((p) => p.data ?? []);
  const checkErrors = parts.reduce((s, p) => s + p.errors, 0);
  // a mostly failed check is not a result: stop before anything is saved
  if (checkErrors > Math.max(5, 0.2 * (out.length + checkErrors)))
    throw new Error(`check: ${checkErrors} of ${out.length + checkErrors} searches failed (${firstError.msg ?? "no message"})`);
  if (base.sweepErrors > 0.2 * sweepQueries().length)
    throw new Error(`sweep: ${base.sweepErrors} of ${sweepQueries().length} searches failed (${firstError.msg ?? "no message"})`);
  out.sort((a, b) => Number(a.big_rel > 0) - Number(b.big_rel > 0) || b.new_users - a.new_users);
  const verdicts = judgeAll(out);
  const go = verdicts.filter((v) => v.verdict === "GO");
  const watch = verdicts.filter((v) => v.verdict === "WATCH");
  const meta: DayMeta = { ...base, checked: out.length, go: go.length, watch: watch.length,
    skip: verdicts.length - go.length - watch.length, top: (go[0] ?? watch[0])?.term ?? "", checkErrors };
  const byTerm = new Map(out.map((s) => [s.q, s]));
  const R = `runs/${c.day}/`;
  const st = c.store;

  const rep = [["term", "relevant_on_page1", "max_users_relevant", "n_10k_plus", "new_120d", "new_users_total", "new_max_users", "newest_age_days", "top_new_examples"]];
  for (const s of out) {
    const nw = entrants(s);
    rep.push([s.q, s.n_rel, s.max_rel, s.big_rel, s.n_new, s.new_users, s.new_max, nw.length ? Math.min(...nw.map((r) => r.age!)) : "",
      nw.slice(0, 3).map((r) => `${r.name.slice(0, 50)} (${r.users}, ${r.age}d)`).join(" | ")] as unknown as string[]);
  }
  await st.putText(R + "report.csv", csv(rep), "text/csv; charset=utf-8");
  await st.putText(R + "judged.csv", csv([COLS, ...verdicts.map((v) => COLS.map((k) => v[k]))]), "text/csv; charset=utf-8");
  const cell = (x: unknown) => String(x).replaceAll("|", "/");
  const md = [`# New-term scan ${c.day}`, "",
    `New ids since last snapshot: ${meta.new} (details read: ${meta.fresh}). Terms checked: ${out.length}. GO: ${go.length}, WATCH: ${watch.length}, SKIP: ${meta.skip}.`, "",
    "| verdict | score | term | why | leader |", "| --- | --- | --- | --- | --- |",
    ...[...go, ...watch].slice(0, 30).map((v) => `| ${v.verdict} | ${v.score} | ${cell(v.term)} | ${cell(v.reasons)} | ${cell(v.leader)} |`)];
  if (!go.length && !watch.length) md.push("| - | - | nothing passed today | | |");
  await st.putText(R + "summary.md", md.join("\n") + "\n", "text/markdown; charset=utf-8");
  await st.putText(R + "new.txt", (await st.getText(tmp(c, "new.txt"))) ?? "");

  const shown = [...go, ...watch, ...verdicts.filter((v) => v.verdict === "SKIP").slice(0, 30)];
  const ents: DayData["entrants"] = {};
  for (const v of [...go, ...watch]) {
    const s = byTerm.get(v.term);
    if (s) ents[v.term] = entrants(s).slice(0, 12).map((r) => ({ name: r.name.slice(0, 80), users: r.users, age: r.age! }));
  }
  await putJson(st, R + "day.json", { day: c.day, meta, cats, verdicts: shown, entrants: ents } satisfies DayData);

  // indexes for the overview and the trends page
  const days = await getJson<Record<string, DayMeta>>(st, "index/days.json", {});
  days[c.day] = meta;
  const keep = Object.keys(days).sort().slice(-SCAN.trendDays);
  await putJson(st, "index/days.json", Object.fromEntries(keep.map((d) => [d, days[d]])));
  const idx = await getJson<TermIndex>(st, "index/terms.json", {});
  for (const byDay of Object.values(idx)) delete byDay[c.day]; // a re-run replaces the day
  const vmap = new Map(verdicts.map((v) => [v.term, v]));
  for (const s of out) {
    const e = entrants(s);
    const v = vmap.get(s.q);
    (idx[s.q] ??= {})[c.day] = [e.length, e.reduce((a, r) => a + r.users, 0), e[0]?.users ?? 0, s.big_rel, (v?.verdict ?? "S")[0], v?.score ?? 0];
  }
  const keepSet = new Set(keep);
  const pruned: TermIndex = {};
  for (const [t, ds] of Object.entries(idx)) {
    const kept = Object.fromEntries(Object.entries(ds).filter(([d]) => keepSet.has(d)));
    if (Object.keys(kept).length) pruned[t] = kept;
  }
  await putJson(st, "index/terms.json", pruned);
  await putJson(st, "latest.json", { ...meta, day: c.day, finished: Math.floor(Date.now() / 1000) });
  return meta;
}

/** Mark today's snapshot complete, keep two snapshots and 30 days of runs, drop scratch files. */
export async function finish(c: Ctx) {
  const st = c.store;
  await st.putText("snap/LATEST", c.day);
  const snaps = (await st.list("snap/")).filter((k) => k.endsWith(".txt")).sort();
  const oldSnaps = snaps.filter((k) => k < `snap/${c.day}.txt`).slice(0, -1);
  const cutoff = new Date(Date.now() - SCAN.keepRunsDays * 864e5).toISOString().slice(0, 10);
  const oldRuns = (await st.list("runs/")).filter((k) => k.split("/")[1] < cutoff);
  await st.delete([...oldSnaps, ...oldRuns, ...(await st.list(`tmp/${c.run}/`))]);
  return { droppedSnapshots: oldSnaps.length, droppedRunFiles: oldRuns.length };
}
