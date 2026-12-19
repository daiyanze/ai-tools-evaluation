/**
 * Extensions by name or id (/items) and one extension with the user counts kept for it (/item?id=).
 * Both ask the Worker, which reads the scan's database (src/items.ts); nothing here is a pre-built file.
 */
import { REFRESH } from "../src/config";
import type { Change, ItemHit, ItemPage, Reading } from "../src/items";
import { usersChart } from "./itemchart";
import type { Ctx } from "./terms";
import { help } from "./ui";

const q = encodeURIComponent;
const storePage = (id: string) => `https://chromewebstore.google.com/detail/x/${id}`;
const chip = (cls: string, label: string) => `<span class="chipst ${cls}"><i></i>${label}</span>`;
const DAY = 864e5;
const t = (day: string) => Date.parse(day + "T00:00:00Z");
const daysSince = (day: string, now: number) => Math.max(0, Math.floor((now - t(day)) / DAY));

async function ask<T>(url: string): Promise<T> {
  const r = await fetch(url);
  const body = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) throw new Error(body.error ?? `HTTP ${r.status}`);
  return body;
}

const hitRows = (hits: ItemHit[], { esc, fmt }: Pick<Ctx, "esc" | "fmt">) => hits.map((x) => `<tr><td><a class="t" href="/item?id=${x.id}" translate="no">${esc(x.name)}</a></td>
<td class="n">${x.users === null ? "" : fmt(x.users)}</td><td class="n">${x.rating && x.ratings ? `${x.rating.toFixed(1)} (${fmt(x.ratings)})` : ""}</td>
<td translate="no">${esc(x.category ?? "")}</td><td class="mono nw">${x.created ?? ""}</td><td class="mono nw">${x.updated ?? ""}</td><td class="mono nw">${x.read ?? ""}</td></tr>`).join("");
const HIT_HEAD = `<thead><tr><th>extension</th><th class="n">users</th><th class="n">rating (count)</th><th>category</th><th>launched</th><th>updated</th><th>read on</th></tr></thead>`;

/** /items: type words of a name, an id or a store address. The words live in the address (?q=). */
export async function itemsPage(c: Ctx) {
  const { app, esc } = c;
  const q0 = new URLSearchParams(location.search).get("q") ?? "";
  document.title = "Extensions · Nichedawn";
  app.innerHTML = `<h1>Extensions${help("Every extension the scan has read. One launched in the last 90 days is read again about once a week, any other about once a month, so a number here can be that old.")}</h1>
<form class="fbar" id="xf"><label for="xq">Name, id or store address</label><input type="search" id="xq" name="q" maxlength="80" placeholder="claude export" required value="${esc(q0)}" style="flex:1;min-width:12rem">
<button type="submit">Search</button></form><div id="xr" aria-live="polite"></div>`;
  const out = document.getElementById("xr")!, input = document.getElementById("xq") as HTMLInputElement;

  async function run(text: string) {
    out.innerHTML = `<p class="loading">Searching…</p>`;
    try {
      const { items } = await ask<{ items: ItemHit[] }>(`/api/items?q=${q(text)}`);
      if (input.value.trim() !== text) return; // a newer search is on its way
      out.innerHTML = items.length
        ? `<div class="card scroll"><table>${HIT_HEAD}<tbody>${hitRows(items, c)}</tbody></table></div>`
        : `<p class="meta">No extension the scan has read has these words in its name.</p>`;
    } catch (e) {
      out.innerHTML = `<p class="err">${esc((e as Error).message)}</p>`;
    }
  }
  document.getElementById("xf")!.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    history.replaceState(null, "", `/items?q=${q(text)}`);
    void run(text);
  });
  if (q0.trim()) await run(q0.trim());
  else input.focus();
}

const signed = (n: number, fmt: (n: number) => string) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmt(Math.abs(n))}`;

/** /item?id=: one extension. */
export async function itemPage(c: Ctx) {
  const { app, esc, fmt, bindTips } = c;
  const id = new URLSearchParams(location.search).get("id") ?? "";
  document.title = "Extension · Nichedawn";
  let p: ItemPage;
  try {
    p = await ask<ItemPage>(`/api/item?id=${q(id)}`);
  } catch (e) {
    return void (app.innerHTML = `<h1>Extension</h1><p class="err">${esc((e as Error).message)}</p>
<p class="meta"><a href="/items">Search extensions</a>${/^[a-p]{32}$/.test(id) ? ` · <a href="${storePage(id)}">Store page</a>` : ""}</p>`);
  }
  const x = p.item, now = Date.now(), h = p.history;
  document.title = `${x.name} · Nichedawn`;
  const young = !!x.created && daysSince(x.created, now) <= REFRESH.recentDays;
  const every = young ? REFRESH.recentCycleDays : REFRESH.cycleDays;
  const tile = (v: string, l: string) => `<div class="tile"><div class="v">${v}</div><div class="l">${l}</div></div>`;
  const delta = (ch: Change | null, label: string) => (ch ? tile(signed(ch.gain, fmt), `${label} (${ch.from.day} to ${ch.to.day})`) : "");
  const users = h.length < 2
    ? `<div class="card"><p class="meta">${h.length ? `One reading so far: ${fmt(h[0].users)} users on ${h[0].day}.` : "The store shows no user count for this extension yet."} The scan reads this extension about every ${every} days and keeps a count when it changed.</p></div>`
    : `<div class="card">${usersChart(h, fmt, Math.max(320, Math.min(1160, app.clientWidth - 32)))}
<details><summary>Readings</summary><table><tr><th>day</th><th class="n">users</th><th class="n">change</th></tr>${[...h].reverse().map((r, i, a) => `<tr><td class="mono">${r.day}</td><td class="n">${r.users.toLocaleString("en-US")}</td><td class="n">${a[i + 1] ? signed(r.users - a[i + 1].users, fmt) : ""}</td></tr>`).join("")}</table></details></div>`;
  app.innerHTML = `<div class="phead"><div><h1><span translate="no">${esc(x.name)}</span> ${p.gone ? chip("s-suspected-spam", "Left the store") : ""}${help(`Read off the extension's store page on ${x.read}. The scan reads an extension launched in the last ${REFRESH.recentDays} days about every ${REFRESH.recentCycleDays} days and any other about every ${REFRESH.cycleDays} days, and keeps a user count only when it changed, so the line below has a point per change it saw, not per day.`)}</h1></div>
<div class="right">${p.gone ? "" : `<a class="btn" href="${storePage(x.id)}">Store page</a>`}${x.site ? `<a class="btn" href="https://${esc(x.site)}" rel="noopener nofollow" translate="no">${esc(x.site)}</a>` : ""}<a class="btn" href="/items?q=${q(x.name.split(/\s+/).slice(0, 2).join(" "))}">Similar names</a></div></div>
<p class="sub">${[x.summary ? `<span translate="no">${esc(x.summary)}</span>` : "", x.category ? `<span translate="no">${esc(x.category)}</span>` : ""].filter(Boolean).join(" · ")}</p>
<div class="tiles">${tile(p.latest ? p.latest.users.toLocaleString("en-US") : "–", p.latest ? `users on ${p.latest.day}` : "no user count shown")}${delta(p.week, "in a week")}${delta(p.month, "in a month")}
${tile(x.rating && x.ratings ? x.rating.toFixed(1) : "–", x.ratings ? `rating from ${fmt(x.ratings)}` : "no ratings")}
${x.created ? tile(`${fmt(daysSince(x.created, now))} d`, `since launch on ${x.created}`) : ""}
${x.updated ? tile(`${fmt(daysSince(x.updated, now))} d`, `since the last update on ${x.updated}`) : ""}</div>
${p.gone ? `<p class="meta">Missing from the store's list since ${p.gone}.</p>` : ""}
<h2>Users</h2>${users}
${p.siblings.length ? `<h2>Same publisher</h2><div class="card scroll"><table>${HIT_HEAD}<tbody>${hitRows(p.siblings, c)}</tbody></table></div>` : ""}
<p class="meta mono" translate="no">${x.id}</p>`;
  bindTips(app);
}
