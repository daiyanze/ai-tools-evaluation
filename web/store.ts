/**
 * Store activity (/store): three boards of the whole store, each a table. New: extensions that joined
 * the store's list. Left: ones that went missing from it. Rising: ones whose latest user count is above
 * the one before. The board, its window and its order live in the address (?b=, ?d=, ?s=).
 */
import { BOARD, type Board, type BoardKind, type GoneRow, type NewRow, type RisingRow } from "../src/boards";
import type { Ctx } from "./terms";
import { help } from "./ui";

const TABS: [BoardKind, string][] = [["new", "New listings"], ["gone", "Left the store"], ["rising", "Rising"]];
const WINDOW: Record<number, string> = { 1: "Latest scan", 7: "7 days", 30: "30 days" };
const SORTS: [string, string][] = [["gain", "Most users gained"], ["rate", "Fastest growth"]];

export async function storePage({ app, esc, fmt }: Ctx) {
  const p = new URLSearchParams(location.search);
  const kind = (TABS.find(([k]) => k === p.get("b"))?.[0] ?? "new") as BoardKind;
  const days = BOARD.windows.includes(Number(p.get("d"))) ? Number(p.get("d")) : 7;
  const sort = p.get("s") === "rate" ? "rate" : "gain";
  const href = (o: { b?: string; d?: number; s?: string }) => {
    const b = o.b ?? kind, u = new URLSearchParams({ b });
    if (b === "rising") u.set("s", o.s ?? sort);
    else u.set("d", String(o.d ?? days));
    return `/store?${u}`;
  };
  const pill = (to: string, label: string, on: boolean) => `<a class="btn pill${on ? " on" : ""}" href="${to}"${on ? ' aria-current="true"' : ""}>${label}</a>`;
  document.title = "Store activity · Nichedawn";
  app.innerHTML = `<h1>Store activity${help(`The whole store, not only the checked terms. <b>New listings</b>: extensions that joined the store's public list; some were made earlier and only now listed, so the launch date is shown. <b>Left the store</b>: extensions missing from the list; only ones the scan had read have a name to show. <b>Rising</b>: the latest user count against the one before it, for extensions read in the last ${BOARD.risingDays} days. The scan reads a recent extension about weekly and any other about monthly, so compare the gain a day, not the gain. Fastest growth counts extensions that had ${BOARD.rateFloor}+ users. Each board shows its top ${BOARD.rows}.`)}</h1>
<div class="frow"><span class="fgroup">${TABS.map(([k, n]) => pill(href({ b: k }), n, k === kind)).join("")}</span>
<span class="fgroup" style="margin-left:.9rem">${kind === "rising" ? SORTS.map(([k, n]) => pill(href({ s: k }), n, k === sort)).join("") : BOARD.windows.map((d) => pill(href({ d }), WINDOW[d], d === days)).join("")}</span>
<span class="meta right" id="sn"></span></div>
<div id="sb" aria-live="polite" style="margin-top:12px"><p class="loading">Loading…</p></div>`;
  const out = document.getElementById("sb")!, count = document.getElementById("sn")!;
  const name = (r: { id: string; name: string }) => `<a class="t" href="/item?id=${r.id}" translate="no">${esc(r.name)}</a>`;
  const users = (n: number | null) => (n === null ? "" : n.toLocaleString("en-US"));
  const table = (head: string, rows: string[]) => `<div class="card scroll"><table><thead><tr>${head}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
  try {
    const r = await fetch(`/api/board?kind=${kind}&${kind === "rising" ? `sort=${sort}` : `days=${days}`}`);
    const b = (await r.json().catch(() => ({}))) as Board<NewRow & GoneRow & RisingRow> & { error?: string };
    if (!r.ok) throw new Error(b.error ?? `HTTP ${r.status}`);
    if (!b.latest) return void (out.innerHTML = `<p class="meta">No finished scan yet.</p>`);
    count.textContent = b.total > b.rows.length ? `top ${fmt(b.rows.length)} of ${fmt(b.total)}` : `${fmt(b.total)} in all`;
    if (!b.rows.length) {
      out.innerHTML = `<p class="meta">${kind === "rising" ? "No extension has two readings close enough to compare yet." : kind === "gone" && b.total ? `${fmt(b.total)} left the list from ${b.from} to ${b.latest}, none of which the scan had read.` : `Nothing from ${b.from} to ${b.latest}.`}</p>`;
      return;
    }
    if (kind === "new")
      out.innerHTML = table(`<th>extension</th><th class="n">users</th><th>category</th><th>launched</th><th>listed</th><th>read on</th>`,
        b.rows.map((x) => `<tr><td>${name(x)}</td><td class="n">${users(x.users)}</td><td translate="no">${esc(x.category ?? "")}</td><td class="mono nw">${x.created ?? ""}</td><td class="mono nw">${x.day}</td><td class="mono nw">${x.read ?? ""}</td></tr>`));
    else if (kind === "gone")
      out.innerHTML = table(`<th>extension</th><th class="n">users</th><th>category</th><th>launched</th><th>updated</th><th>read on</th><th>missing since</th>`,
        b.rows.map((x) => `<tr><td>${name(x)}</td><td class="n">${users(x.users)}</td><td translate="no">${esc(x.category ?? "")}</td><td class="mono nw">${x.created ?? ""}</td><td class="mono nw">${x.updated ?? ""}</td><td class="mono nw">${x.read ?? ""}</td><td class="mono nw">${x.day}</td></tr>`));
    else
      out.innerHTML = table(`<th>extension</th><th class="n">users</th><th class="n">gained</th><th class="n">growth</th><th class="n">a day</th><th>between</th><th>launched</th>`,
        b.rows.map((x) => `<tr><td>${name(x)}</td><td class="n">${users(x.users)}</td><td class="n">+${users(x.gain)}</td><td class="n">${x.before > 0 ? `+${fmt(Math.round((100 * x.gain) / x.before))}%` : ""}</td><td class="n">+${fmt(x.pace)}</td>
<td class="mono nw">${x.before_day} → ${x.day}</td><td class="mono nw">${x.created ?? ""}</td></tr>`));
  } catch (e) {
    out.innerHTML = `<p class="err">${esc((e as Error).message)}</p>`;
  }
}
