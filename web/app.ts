/**
 * The result site: overview (/), one day (/day/<day>), the terms explorer (/terms, in terms.ts), keyword trends (/trends),
 * the instant check (/check) and alerts-and-data page (/export) in extras.ts, the term brief (/term) and Wins (/wins) in brief.ts, publishers (/devs, /dev) and the week (/week) in more.ts, extensions by name or id (/items, /item) in item.ts, and the store's new, gone and rising extensions (/store) in store.ts.
 * Pages are drawn in the browser from small JSON files the scan wrote in advance, so the server only
 * hands out files. Charts are inline SVG; every value is also in a table, so nothing depends on hovering.
 */
import type { DayData, DayMeta, TermIndex } from "../src/types";
import { homePage } from "./home";
import { help } from "./ui";
import { pager } from "./pager";
import { termPage, winsPage } from "./brief";
import { checkPage, exportPage, gapsBlock } from "./extras";
import { devPage, devsPage, recordPage, weekPage } from "./more";
import { itemPage, itemsPage } from "./item";
import { storePage } from "./store";
import { termsPage } from "./terms";
import { bindLangButton, startI18n } from "./i18n";

type Days = Record<string, DayMeta>;

const app = document.getElementById("app")!;
const tip = document.getElementById("tip")!;
const rail = document.querySelector<HTMLElement>(".rail")!, menu = document.getElementById("menu")!;
const cache = new Map<string, Promise<unknown>>();

function load<T>(url: string): Promise<T> {
  if (!cache.has(url))
    cache.set(url, fetch(url).then((r) => {
      if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
      return r.json();
    }));
  return cache.get(url) as Promise<T>;
}

// ---------------------------------------------------------------- helpers

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const fmt = (n: number | null | undefined) => {
  const v = Math.round(n ?? 0);
  return v >= 10000 ? `${(v / 1000).toFixed(1).replace(".0", "")}k` : v.toLocaleString("en-US");
};
const q = encodeURIComponent;
/** One chip for every status and verdict on every page: cls picks the colour (s-… or v-…). */
const chip = (cls: string, label: string) => `<span class="chipst ${cls}"><i></i>${esc(label)}</span>`;
const verdictChip = (v: string) => chip("v-" + v.toLowerCase(), v);
const title = (t?: string) => (document.title = t ? `${t} · Nichedawn` : "Nichedawn");
const storeLink = (t: string) => `https://chromewebstore.google.com/search/${q(t)}`;

function niceStep(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (v <= m * p) return m * p;
  return 10 * p;
}

function tiles(items: [string, string | number, string][]) {
  return `<div class="tiles">${items.map(([c, v, l]) => `<div class="tile ${c}"><div class="v">${esc(v)}</div><div class="l">${esc(l)}</div></div>`).join("")}</div>`;
}

function details(summary: string, head: string[], rows: (string | number)[][], numeric: number[] = []) {
  const th = head.map((h, i) => `<th${numeric.includes(i) ? " class='n'" : ""}>${esc(h)}</th>`).join("");
  const tr = rows.map((r) => `<tr>${r.map((c, i) => `<td${numeric.includes(i) ? " class='n'" : ""}>${esc(c)}</td>`).join("")}</tr>`).join("");
  return `<details><summary>${esc(summary)}</summary><table><tr>${th}</tr>${tr}</table></details>`;
}

/** Tooltips: any element with data-v (value) and data-l (label). */
function bindTips(root: ParentNode) {
  root.querySelectorAll<SVGElement | HTMLElement>("[data-v]").forEach((el) => {
    el.setAttribute("tabindex", "0");
    const show = (e: Event) => {
      tip.textContent = "";
      const b = document.createElement("b");
      b.textContent = el.dataset.v ?? "";
      const s = document.createElement("span");
      s.textContent = el.dataset.l ?? "";
      tip.append(b, s);
      tip.style.display = "block";
      const r = el.getBoundingClientRect();
      const pe = e as PointerEvent;
      const x = pe.clientX ?? r.left + r.width / 2, y = pe.clientY ?? r.top;
      tip.style.left = `${Math.min(x + 12, innerWidth - tip.offsetWidth - 8)}px`;
      tip.style.top = `${Math.max(y - tip.offsetHeight - 10, 8)}px`;
    };
    const hide = () => (tip.style.display = "none");
    el.addEventListener("pointermove", show);
    el.addEventListener("focus", show);
    el.addEventListener("pointerleave", hide);
    el.addEventListener("blur", hide);
  });
}

const barPath = (x: number, y: number, w: number, h: number) => {
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
};

// ---------------------------------------------------------------- charts

function barsByDay(history: [string, number][], W = 1000, H = 220) {
  if (!history.length) return "<p class='meta'>No runs yet.</p>";
  const L = 48, B = 26, T = 10;
  const max = Math.max(...history.map((h) => h[1]));
  const step = niceStep(max / 4);
  const yMax = step * Math.max(1, Math.ceil(max / step));
  const y = (v: number) => T + (H - T - B) * (1 - v / yMax);
  const slot = (W - L) / history.length, bw = Math.max(Math.min(slot - 2, 28), 2);
  let s = `<svg viewBox="0 0 ${W} ${H}" style="max-width:${W}px" role="img" aria-label="New extensions per day">`;
  for (let v = 0; v <= yMax + 1e-9; v += step)
    s += `<line class="gl" x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${fmt(v)}</text>`;
  const every = Math.max(1, Math.ceil(history.length / 10));
  history.forEach(([d, v], i) => {
    const x = L + i * slot + (slot - bw) / 2, h = H - B - y(v);
    s += `<a href="/day/${d}"><rect class="hit" x="${L + i * slot}" y="${T}" width="${slot}" height="${H - T - B}" data-v="${fmt(v)} new" data-l="${d}"/></a>`;
    if (h > 0) s += `<path class="bar" d="${barPath(x, y(v), bw, h)}" pointer-events="none"/>`;
    if (i % every === 0 || i === history.length - 1) s += `<text x="${x + bw / 2}" y="${H - 8}" text-anchor="middle">${d.slice(5)}</text>`;
  });
  return s + `<line class="ax" x1="${L}" x2="${W}" y1="${H - B}" y2="${H - B}"/></svg>`;
}

function hbars(pairs: [string, number][]) {
  if (!pairs.length) return "<p class='meta'>No new extensions with details on this day.</p>";
  const W = 640, L = 120, R = 50, row = 22, H = row * pairs.length + 6, top = Math.max(...pairs.map((p) => p[1]));
  const total = pairs.reduce((a, p) => a + p[1], 0);
  let s = `<svg viewBox="0 0 ${W} ${H}" style="max-width:${W}px" role="img" aria-label="New extensions by category">`;
  pairs.forEach(([lab, c], i) => {
    const y0 = 3 + i * row, w = ((W - L - R) * c) / top, bh = row - 6, r = Math.min(4, w / 2);
    s += `<text x="${L - 8}" y="${y0 + bh - 4}" text-anchor="end">${esc(lab)}</text>`;
    s += `<rect class="hit" x="0" y="${y0 - 2}" width="${W}" height="${row}" data-v="${fmt(c)} (${Math.round((100 * c) / total)}%)" data-l="${esc(lab)}"/>`;
    if (w > 0) s += `<path class="bar" pointer-events="none" d="M${L},${y0}H${L + w - r}Q${L + w},${y0} ${L + w},${y0 + r}V${y0 + bh - r}Q${L + w},${y0 + bh} ${L + w - r},${y0 + bh}H${L}Z"/>`;
    s += `<text class="lbl" x="${L + w + 6}" y="${y0 + bh - 4}">${fmt(c)}</text>`;
  });
  return s + "</svg>";
}

/** Entrants of one term: x = days since launch (newest right), y = users (log). The leader is orange. */
function wave(rows: { name: string; users: number; age: number }[]) {
  const W = 520, H = 200, L = 44, B = 24, T = 8, R = 10;
  const lmax = Math.ceil(Math.log10(Math.max(10, ...rows.map((r) => r.users)) + 1));
  const xmax = Math.max(7, Math.min(120, Math.max(0, ...rows.map((r) => r.age)) + 2));
  const x = (a: number) => L + ((W - L - R) * (xmax - a)) / xmax;
  const y = (u: number) => T + (H - T - B) * (1 - Math.log10(u + 1) / lmax);
  let s = `<svg viewBox="0 0 ${W} ${H}" style="max-width:${W}px" role="img" aria-label="Entrants by age and users">`;
  for (let p = 0; p <= lmax; p++) {
    const v = p ? 10 ** p - 1 : 0;
    s += `<line class="gl" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${fmt(p ? 10 ** p : 0)}</text>`;
  }
  const step = xmax <= 10 ? 1 : xmax <= 60 ? 7 : 30;
  for (let a = 0; a <= xmax; a += step) s += `<text x="${x(a)}" y="${H - 6}" text-anchor="middle">${a}d</text>`;
  s += `<line class="ax" x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/>`;
  [...rows].reverse().forEach((r, ri) => {
    const lead = ri === rows.length - 1;
    s += `<circle class="hit" cx="${x(r.age)}" cy="${y(r.users)}" r="12" data-v="${fmt(r.users)} users, ${r.age}d old" data-l="${esc(r.name)}"/>`;
    s += `<circle class="dot${lead ? " lead" : ""}" cx="${x(r.age)}" cy="${y(r.users)}" r="5" pointer-events="none"/>`;
  });
  if (rows[0]) {
    const r = rows[0], end = x(r.age) > W * 0.6;
    s += `<text class="lbl" x="${x(r.age) + (end ? -9 : 9)}" y="${y(r.users) - 8}" text-anchor="${end ? "end" : "start"}">${esc(r.name.slice(0, 28))}</text>`;
  }
  return s + "</svg>";
}

// ---------------------------------------------------------------- pages

async function overview() {
  const days = await load<Days>("/data/index/days.json");
  const ds = Object.keys(days).sort();
  if (!ds.length) return void (app.innerHTML = "<h1>Scan log</h1><p class='meta'>No finished scan yet.</p>");
  const latest = ds[ds.length - 1], m = days[latest];
  const sum = (k: "go" | "watch") => ds.reduce((a, d) => a + (days[d][k] || 0), 0);
  title("Scan log");
  app.innerHTML = `<h1>Scan log</h1>
${tiles([["", fmt(m.new), `new extensions on ${latest}`], ["", ds.length, "days scanned"], ["go", sum("go"), "GO terms, all days"], ["watch", sum("watch"), "WATCH terms, all days"]])}
<div class="fbar"><label for="day">Open a day</label><select id="day">${[...ds].reverse().map((d) => `<option>${d}</option>`).join("")}</select>
<label for="from">or list days from</label><input type="date" id="from" min="${ds[0]}" max="${latest}" value="${ds[0]}">
<label for="to">to</label><input type="date" id="to" min="${ds[0]}" max="${latest}" value="${latest}"></div>
<h2>New extensions per day</h2><div class="card">${barsByDay(ds.slice(-30).map((d) => [d, days[d].new || 0]))}</div>
<h2>Every day</h2>
<div class="card scroll"><table id="days"><thead><tr><th>day</th><th class="n">new</th><th class="n">delisted</th><th class="n">terms checked</th><th class="n">GO</th><th class="n">WATCH</th><th>top term</th></tr></thead><tbody id="daysb"></tbody></table><div id="daysp"></div></div>`;
  const dayRow = (d: string) => { const x = days[d]; return `<tr><td><a class="t mono" href="/day/${d}">${d}</a></td><td class="n">${fmt(x.new)}</td><td class="n">${fmt(x.gone)}</td><td class="n">${fmt(x.checked)}</td><td class="n">${x.go || 0}</td><td class="n">${x.watch || 0}</td><td>${x.top ? `<a href="/trends?t=${q(x.top)}">${esc(x.top)}</a>` : ""}</td></tr>`; };
  const dayPages = pager(document.getElementById("daysb")!, document.getElementById("daysp")!);
  (document.getElementById("day") as HTMLSelectElement).onchange = (e) => go(`/day/${(e.target as HTMLSelectElement).value}`);
  const range = () => {
    const f = (document.getElementById("from") as HTMLInputElement).value, t = (document.getElementById("to") as HTMLInputElement).value;
    dayPages.set([...ds].reverse().filter((d) => (!f || d >= f) && (!t || d <= t)).map(dayRow));
  };
  range();
  document.getElementById("from")!.onchange = range;
  document.getElementById("to")!.onchange = range;
  bindTips(app);
}

async function dayPage(day: string) {
  const [d, days] = await Promise.all([load<DayData>(`/data/runs/${day}/day.json`), load<Days>("/data/index/days.json")]);
  const m = d.meta;
  const shown = d.verdicts.filter((v) => v.verdict !== "SKIP");
  const ds = Object.keys(days).sort();
  const i = ds.indexOf(day);
  const prev = i > 0 ? ds[i - 1] : null, next = i >= 0 && i < ds.length - 1 ? ds[i + 1] : null;
  const cards = shown.slice(0, 24).map((v) => {
    const rows = d.entrants[v.term] ?? [];
    return `<div class="card term"><h3>${verdictChip(v.verdict)}<a href="${storeLink(v.term)}">${esc(v.term)}</a>
<span class="meta">score ${v.score} · <a href="/term?t=${q(v.term)}">brief</a> · <a href="/trends?t=${q(v.term)}">trend</a></span></h3><p class="why">${esc(v.reasons)}</p>
${rows.length ? wave(rows) : "<p class='meta'>No entrants.</p>"}
${details("Entrants table", ["extension", "users", "days"], rows.map((r) => [r.name, fmt(r.users), r.age]), [1, 2])}</div>`;
  });
  const vt = d.verdicts.map((v) => `<tr><td>${verdictChip(v.verdict)}</td><td class="n">${v.score}</td><td><a class="t" href="/term?t=${q(v.term)}">${esc(v.term)}</a></td><td>${esc(v.reasons)}</td><td>${esc(v.leader)}</td></tr>`);
  title(`Scan of ${day}`);
  app.innerHTML = `<div class="phead"><div><h1>Scan of ${day}${help(`Compared with the snapshot of ${esc(m.prev || "n/a")}; details read for ${fmt(m.fresh)} new extensions. Charts: each dot is an extension with the term in its name, launched in the last 120 days (log scale). The verdict table lists GO and WATCH, then the best 30 SKIPs.`)}</h1></div>
<div class="right">${prev ? `<a class="btn mono" href="/day/${prev}">← ${prev}</a>` : ""}${next ? `<a class="btn mono" href="/day/${next}">${next} →</a>` : ""}<a class="btn" href="/terms?day=${day}">Explore terms</a></div></div>
${tiles([["", fmt(m.new), "new extensions since the last snapshot"], ["", fmt(m.checked), "terms checked"], ["go", m.go, "GO: build now"], ["watch", m.watch, "WATCH: look by hand"]])}
<h2>GO and WATCH terms</h2>
<div class="legend"><span><i style="--dot:var(--series-2)"></i>leader</span><span><i style="--dot:var(--series-1)"></i>other entrants</span></div>
<div class="grid2">${cards.join("") || "<p class='meta'>Nothing passed on this day.</p>"}</div>
<div class="grid2"><div><h2>New extensions by category</h2><div class="card">${hbars(d.cats)}
${details("Table", ["category", "new"], d.cats.map(([c, n]) => [c, fmt(n)]), [1])}</div></div></div>
${gapsBlock(d, { esc, fmt })}
<h2>Verdicts</h2>
<p class="meta"><a href="/data/runs/${day}/judged.csv">judged.csv</a> · <a href="/data/runs/${day}/report.csv">report.csv</a> · <a href="/data/runs/${day}/summary.md">summary.md</a> · <a href="/data/runs/${day}/new.csv">new extensions</a> · <a href="/data/runs/${day}/new.txt">new ids</a></p>
<div class="card scroll"><table><thead><tr><th>verdict</th><th class="n">score</th><th>term</th><th>why</th><th>leader (users, days)</th></tr></thead><tbody id="vtb"></tbody></table><div id="vtp"></div></div>`;
  pager(document.getElementById("vtb")!, document.getElementById("vtp")!).set(vt);
  bindTips(app);
}

// ---------------------------------------------------------------- trends

type Status = "new" | "rising" | "flat" | "taken" | "gone";
const STATUS: Record<Status, string> = { new: "new", rising: "rising", flat: "flat", taken: "taken", gone: "not seen today" };
/** Trend statuses share the colours of the Terms page statuses they are closest to. */
const STATUS_CLS: Record<Status, string> = { new: "s-new", rising: "s-heating", flat: "s-dormant", taken: "s-taken", gone: "s-dormant" };
const VERDICT: Record<string, string> = { G: "GO", W: "WATCH", S: "SKIP" };
const METRIC = { u: [1, "Users of new entrants (total)"], n: [0, "New entrants"], lu: [2, "Leader users"] } as const;

async function trends() {
  const [idx, days] = await Promise.all([load<TermIndex>("/data/index/terms.json"), load<Days>("/data/index/days.json")]);
  const ds = Object.keys(days).sort(), L = ds[ds.length - 1];
  const terms = Object.entries(idx).map(([t, byDay]) => {
    const ks = Object.keys(byDay).sort();
    const last = byDay[ks[ks.length - 1]], back = byDay[ks[Math.max(0, ks.length - 4)]];
    const du = last[1] - back[1];
    const age = ds.indexOf(L) - ds.indexOf(ks[0]);
    let st: Status = "flat";
    if (ks[ks.length - 1] < L) st = "gone";
    else if (last[3] > 0) st = "taken";
    else if (age <= 2) st = "new";
    else if (du >= Math.max(20, back[1] * 0.2)) st = "rising";
    return { t, byDay, first: ks[0], last, du, st, v: last[4] };
  });
  const params = new URLSearchParams(location.search);
  let sel = params.getAll("t").filter((t) => idx[t]).slice(0, 3);
  if (!sel.length) sel = terms.filter((x) => x.v !== "S").sort((a, b) => b.last[5] - a.last[5]).slice(0, 2).map((x) => x.t);
  let sortKey = "du", dir = -1;

  title("Keyword trends");
  app.innerHTML = `<h1>Keyword trends${help(`Every checked term, day by day over the last ${ds.length} day(s). Numbers count extensions launched in the last 120 days with the term in their name. <b>new</b>: first seen in the last 2 days. <b>rising</b>: total users grew 20%+ (and 20+) over the last 3 checks. <b>taken</b>: an extension with 10,000+ users has the term.`)}</h1>
<h2>Compare</h2>
<div class="fbar"><label for="metric">Measure</label><select id="metric">${Object.entries(METRIC).map(([k, [, n]]) => `<option value="${k}">${n}</option>`).join("")}</select><span class="legend right" id="leg"></span></div>
<div class="card" id="cmp"></div>
<h2>All terms</h2>
<div class="fbar"><input type="search" id="q" placeholder="Filter terms" aria-label="Filter terms">
<label for="st">Status</label><select id="st"><option value="">any</option>${Object.entries(STATUS).map(([k, n]) => `<option value="${k}">${n}</option>`).join("")}</select>
<label for="vf">Verdict today</label><select id="vf"><option value="">any</option><option value="G">GO</option><option value="W">WATCH</option><option value="S">SKIP</option></select>
<span class="meta right" id="count"></span></div>
<div class="card scroll"><table><thead><tr><th>compare</th><th class="sort" data-k="t">term</th><th>status</th><th>users trend</th><th class="n sort" data-k="u">users</th>
<th class="n sort" data-k="du">3-check change</th><th class="n sort" data-k="n">entrants</th><th class="n">leader</th><th class="sort" data-k="first">first seen</th><th>verdict</th></tr></thead><tbody id="tb"></tbody></table><div id="tbp"></div></div>`;

  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const NS = "http://www.w3.org/2000/svg";

  function spark(byDay: Record<string, (number | string)[]>) {
    const W = 90, H = 22, vals = ds.filter((d) => byDay[d]).map((d) => byDay[d][1] as number);
    if (vals.length < 2) return `<svg class="spark" width="${W}" height="${H}"><circle cx="${W - 3}" cy="${H / 2}" r="2" fill="var(--series-1)"/></svg>`;
    const mx = Math.max(...vals, 1), mn = Math.min(...vals);
    const p = vals.map((v, i) => `${i ? "L" : "M"}${(3 + (i * (W - 6)) / (vals.length - 1)).toFixed(1)},${(H - 3 - ((H - 6) * (v - mn)) / Math.max(mx - mn, 1)).toFixed(1)}`).join("");
    return `<svg class="spark" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><path d="${p}"/></svg>`;
  }

  const pages = pager($("tb"), $("tbp"), () => $("tb").querySelectorAll<HTMLInputElement>("input[data-t]").forEach((cb) => (cb.onchange = () => {
    const t = cb.dataset.t!;
    sel = cb.checked ? [...sel, t].slice(-3) : sel.filter((s) => s !== t);
    update(true);
  })));

  /** keepPage: the same rows are redrawn (a tick in the compare column), so stay on the page. */
  function table(keepPage = false) {
    const text = $<HTMLInputElement>("q").value.trim().toLowerCase(), f = $<HTMLSelectElement>("st").value, vf = $<HTMLSelectElement>("vf").value;
    const rows = terms.filter((x) => (!text || x.t.includes(text)) && (!f || x.st === f) && (!vf || x.v === vf));
    const key: Record<string, (x: (typeof terms)[number]) => number | string> = { du: (x) => x.du, u: (x) => x.last[1], n: (x) => x.last[0], first: (x) => x.first, t: (x) => x.t };
    rows.sort((a, b) => { const A = key[sortKey](a), B = key[sortKey](b); return (A < B ? -1 : A > B ? 1 : 0) * dir; });
    $("count").textContent = `${rows.length} of ${terms.length} terms`;
    pages.set(rows.map((x) => `<tr class="${sel.includes(x.t) ? "sel" : ""}"><td><input type="checkbox" data-t="${esc(x.t)}" aria-label="compare ${esc(x.t)}"${sel.includes(x.t) ? " checked" : ""}></td>
<td><a class="t" href="${storeLink(x.t)}">${esc(x.t)}</a></td><td>${chip(STATUS_CLS[x.st], STATUS[x.st])}</td><td>${spark(x.byDay)}</td>
<td class="n">${fmt(x.last[1])}</td><td class="n">${x.du > 0 ? "+" : ""}${fmt(x.du)}</td><td class="n">${x.last[0]}</td><td class="n">${fmt(x.last[2])}</td><td class="mono nw">${x.first}</td>
<td>${VERDICT[x.v] ? verdictChip(VERDICT[x.v]) : ""}</td></tr>`), keepPage);
    app.querySelectorAll<HTMLElement>("th.sort").forEach((th) => th.setAttribute("aria-sort", th.dataset.k === sortKey ? (dir > 0 ? "ascending" : "descending") : "none"));
  }

  function chart() {
    const box = $("cmp"), leg = $("leg");
    leg.textContent = "";
    if (!sel.length) return void (box.innerHTML = "<p class='meta'>Tick up to 3 terms below.</p>");
    const m = $<HTMLSelectElement>("metric").value as keyof typeof METRIC, ix = METRIC[m][0], logy = m !== "n";
    const W = 900, H = 260, Lp = 48, R = 150, T = 12, B = 28;
    const xi = (d: string) => Lp + (W - Lp - R) * (ds.length < 2 ? 1 : ds.indexOf(d) / (ds.length - 1));
    const raw = Math.max(logy ? 10 : 5, ...sel.flatMap((t) => ds.filter((d) => idx[t][d]).map((d) => idx[t][d][ix] as number)));
    const mx = logy ? 10 ** Math.ceil(Math.log10(raw + 1)) : raw;
    const yi = (v: number) => T + (H - T - B) * (1 - (logy ? Math.log10(v + 1) / Math.log10(mx + 1) : v / mx));
    const ticks = logy ? Array.from({ length: Math.ceil(Math.log10(mx + 1)) + 1 }, (_, p) => (p ? 10 ** p : 0)).filter((v) => v <= mx) : [0, Math.round(mx / 2), mx];
    let s = `<svg viewBox="0 0 ${W} ${H}" style="max-width:${W}px" role="img" aria-label="${esc(METRIC[m][1])}">`;
    for (const v of ticks) s += `<line class="gl" x1="${Lp}" x2="${W - R}" y1="${yi(v)}" y2="${yi(v)}"/><text x="${Lp - 6}" y="${yi(v) + 4}" text-anchor="end">${fmt(v)}</text>`;
    const every = Math.max(1, Math.ceil(ds.length / 8));
    ds.forEach((d, i) => { if (i % every === 0 || i === ds.length - 1) s += `<text x="${xi(d)}" y="${H - 8}" text-anchor="middle">${d.slice(5)}</text>`; });
    s += `<line class="ax" x1="${Lp}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/>`;
    const ends: [number, string][] = [];
    sel.forEach((t, k) => {
      const pts = ds.filter((d) => idx[t][d]).map((d) => [xi(d), yi(idx[t][d][ix] as number)]);
      if (pts.length > 1) s += `<path class="ln s${k + 1}" d="${pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("")}"/>`;
      for (const p of pts) s += `<circle class="pt${k + 1}" cx="${p[0]}" cy="${p[1]}" r="4"/>`;
      if (pts.length) ends.push([pts[pts.length - 1][1], t]);
      leg.insertAdjacentHTML("beforeend", `<span><i class="line" style="--dot:var(--series-${k + 1})"></i>${esc(t)}</span>`);
    });
    ends.sort((a, b) => a[0] - b[0]);
    let lastY = -99;
    for (const [y0, t] of ends) { const y = Math.max(y0 + 4, lastY + 14); lastY = y; s += `<text class="lbl" x="${W - R + 8}" y="${y}">${esc(t.length > 20 ? t.slice(0, 19) + "…" : t)}</text>`; }
    s += `<line id="xh" class="xh" y1="${T}" y2="${H - B}" visibility="hidden"/><rect id="hit" x="${Lp}" y="${T}" width="${W - Lp - R}" height="${H - T - B}" fill="transparent"/></svg>`;
    box.innerHTML = s;
    const svg = box.querySelector("svg")!, xh = svg.querySelector("#xh")!, hit = svg.querySelector("#hit")!;
    hit.addEventListener("pointermove", (e) => {
      const ev = e as PointerEvent, r = svg.getBoundingClientRect(), px = ((ev.clientX - r.left) * W) / r.width;
      const best = ds.reduce((b, d) => (Math.abs(xi(d) - px) < Math.abs(xi(b) - px) ? d : b), ds[0]);
      xh.setAttribute("x1", String(xi(best)));
      xh.setAttribute("x2", String(xi(best)));
      xh.setAttribute("visibility", "visible");
      tip.textContent = "";
      const b = document.createElement("b");
      b.textContent = best;
      tip.append(b);
      sel.forEach((t, k) => {
        const row = document.createElement("div"), key = document.createElement("i"), v = document.createElement("strong");
        key.style.cssText = `display:inline-block;width:10px;height:2px;margin-right:6px;vertical-align:3px;background:var(--series-${k + 1})`;
        v.textContent = idx[t][best] ? fmt(idx[t][best][ix] as number) : "–";
        row.append(key, v, document.createTextNode(` ${t}`));
        tip.append(row);
      });
      tip.style.display = "block";
      tip.style.left = `${Math.min(ev.clientX + 12, innerWidth - tip.offsetWidth - 8)}px`;
      tip.style.top = `${Math.max(ev.clientY - tip.offsetHeight - 10, 8)}px`;
    });
    hit.addEventListener("pointerleave", () => { tip.style.display = "none"; xh.setAttribute("visibility", "hidden"); });
  }

  function update(keepPage = false) {
    const u = new URL(location.href);
    u.searchParams.delete("t");
    sel.forEach((t) => u.searchParams.append("t", t));
    history.replaceState(null, "", u);
    table(keepPage);
    chart();
  }
  for (const id of ["q", "st", "vf"]) $(id).addEventListener("input", () => table());
  $("metric").addEventListener("change", chart);
  app.querySelectorAll<HTMLElement>("th.sort").forEach((th) => (th.onclick = () => {
    const k = th.dataset.k!;
    dir = sortKey === k ? -dir : k === "t" ? 1 : -1;
    sortKey = k;
    table();
  }));
  update();
}

// ---------------------------------------------------------------- router

async function route() {
  tip.style.display = "none";
  const p = location.pathname;
  document.querySelectorAll(".nav a").forEach((a) => a.toggleAttribute("aria-current", (a as HTMLAnchorElement).pathname === (p.startsWith("/day/") ? "/stats" : p === "/term" ? "/terms" : p === "/dev" ? "/devs" : p === "/item" ? "/items" : p)));
  rail.classList.remove("open");
  menu.setAttribute("aria-expanded", "false");
  try {
    const m = p.match(/^\/day\/(\d{4}-\d{2}-\d{2})$/);
    if (m) await dayPage(m[1]);
    else if (p === "/terms") await termsPage({ app, esc, fmt, bindTips, loadJson: load });
    else if (p === "/trends") await trends();
    else if (p === "/term") await termPage({ app, esc, fmt, bindTips, loadJson: load });
    else if (p === "/wins") await winsPage({ app, esc, fmt, bindTips, loadJson: load });
    else if (p === "/devs") await devsPage({ app, esc, fmt, bindTips, loadJson: load });
    else if (p === "/dev") await devPage({ app, esc, fmt, bindTips, loadJson: load });
    else if (p === "/week") await weekPage({ app, esc, fmt, bindTips, loadJson: load });
    else if (p === "/record") await recordPage({ app, esc, fmt, bindTips, loadJson: load });
    else if (p === "/check") await checkPage({ app, esc, fmt, bindTips, loadJson: load });
    else if (p === "/export") await exportPage({ app, esc, fmt, bindTips, loadJson: load });
    else if (p === "/items") await itemsPage({ app, esc, fmt, bindTips, loadJson: load });
    else if (p === "/item") await itemPage({ app, esc, fmt, bindTips, loadJson: load });
    else if (p === "/store") await storePage({ app, esc, fmt, bindTips, loadJson: load });
    else if (p === "/stats") await overview();
    else await homePage({ app, esc, fmt, bindTips, loadJson: load });
  } catch (e) {
    app.innerHTML = `<p class="err">Could not load the data: ${esc(e)}</p>`;
  }
}

/** A link inside the site: the right column fades to the new page where the browser can do that. */
function go(href: string) {
  history.pushState(null, "", href);
  scrollTo(0, 0);
  if (document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) document.startViewTransition(route);
  else route();
}

document.addEventListener("click", (e) => {
  const a = (e.target as Element).closest("a");
  if (!a || a.origin !== location.origin || a.target || e.metaKey || e.ctrlKey || e.shiftKey) return;
  if (!/^\/($|day\/|trends|terms?|check|export|wins|devs?|week|record|stats)/.test(a.pathname)) return;
  e.preventDefault();
  go(a.pathname + a.search);
});
// ---------------------------------------------------------------- theme

/** The button flips light/dark and remembers it. With nothing saved, the page follows the system setting. */
{
  const root = document.documentElement, btn = document.getElementById("theme")!;
  const label = () => btn.setAttribute("aria-label", `Switch to ${root.dataset.theme === "dark" ? "light" : "dark"} theme`);
  const saved = () => { try { return localStorage.getItem("theme"); } catch { return null; } };
  btn.onclick = () => {
    root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
    try { localStorage.setItem("theme", root.dataset.theme); } catch { /* private mode: the choice lasts for this visit */ }
    label();
  };
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (e) => {
    if (!saved()) { root.dataset.theme = e.matches ? "dark" : "light"; label(); }
  });
  label();
}

// A "?" help box closes on a click outside it and on Escape.
document.addEventListener("click", (e) => {
  document.querySelectorAll<HTMLDetailsElement>("details.help[open]").forEach((d) => { if (!d.contains(e.target as Node)) d.open = false; });
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") document.querySelectorAll<HTMLDetailsElement>("details.help[open]").forEach((d) => { d.open = false; d.querySelector("summary")?.focus(); });
});

// ---------------------------------------------------------------- rail

// On a narrow window the pages list folds under a Menu button.
menu.onclick = () => menu.setAttribute("aria-expanded", String(rail.classList.toggle("open")));

/** The foot of the rail: the last 14 scans as squares (darker = more terms worth a look), and the newest in words. */
const SLOTS = 14;
load<Days>("/data/index/days.json").then((days) => {
  const ds = Object.keys(days).sort().slice(-SLOTS), box = document.getElementById("scans")!;
  if (!ds.length) return;
  const latest = ds[ds.length - 1], m = days[latest], calls = (d: DayMeta) => (d.go || 0) + (d.watch || 0);
  const cell = (d: string) => {
    const x = days[d], n = calls(x);
    return `<a href="/day/${d}" style="--c:var(--sh${x.go ? 3 : n > 1 ? 2 : n ? 1 : 0})" aria-label="Scan of ${d}" data-v="${d}" data-l="${fmt(x.new)} new extensions, ${x.go || 0} to build, ${x.watch || 0} to watch"></a>`;
  };
  box.innerHTML = `<div class="cells">${"<i></i>".repeat(SLOTS - ds.length)}${ds.map(cell).join("")}</div>
<a href="/day/${latest}">Scan of ${latest.slice(5)}</a>`;
  document.getElementById("nterms")!.textContent = m.checked ? String(m.checked) : "";
  bindTips(box);
}).catch(() => { /* the page itself reports a data error */ });

bindLangButton(document.getElementById("lang")!);
startI18n();
addEventListener("popstate", route);
route();
