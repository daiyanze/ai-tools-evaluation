/** Publishers (/devs, /dev?id=), the week in one page (/week) and the track record (/record). */
import type { Alert } from "../src/alerts";
import type { Dev } from "../src/devs";
import type { Checkpoint, Payoff, TrackRecord } from "../src/record";
import type { Weekly } from "../src/weekly";
import type { Ctx } from "./terms";

const q = encodeURIComponent;
const storePage = (id: string) => `https://chromewebstore.google.com/detail/x/${id}`;
const chip = (cls: string, label: string) => `<span class="chipst ${cls}"><i></i>${label}</span>`;
const iso = (t: number | null) => (t ? new Date(t * 1000).toISOString().slice(0, 10) : "");
const devs = (c: Ctx) => c.loadJson<Dev[]>("/data/devs.json").catch(() => [] as Dev[]);
const NOTE = "Only extensions the scan has read are counted, so a publisher's older ones are usually missing.";

export async function devsPage(c: Ctx) {
  const { app, esc, fmt } = c;
  const all = await devs(c);
  document.title = "Publishers · Nichedawn";
  const only = new URLSearchParams(location.search).get("bulk") === "1";
  const rows = all.filter((d) => !only || d.bulk).slice(0, 300).map((d) => `<tr><td><a class="t" href="/dev?id=${q(d.id)}">${esc(d.name || d.id)}</a></td>
<td>${d.bulk ? chip("s-suspected-spam", "Bulk launches") : ""}</td><td class="n">${d.recent}</td><td class="n">${d.items.length}</td>
<td class="n">${fmt(Math.max(...d.items.map((i) => i.users)))}</td><td>${esc(d.items.slice(0, 3).map((i) => i.name.slice(0, 40)).join(" · "))}</td></tr>`);
  app.innerHTML = `<h1>Publishers</h1>
<p class="sub" title="${NOTE} Publishers with two or more extensions in the catalog. Bulk launches: five or more launches in 30 days with almost no users, usually generated listings.">Who launches a lot.</p>
<div class="fbar"><a class="btn" href="/devs${only ? "" : "?bulk=1"}">${only ? "Show all" : "Only bulk launchers"}</a><span class="meta">${fmt(all.length)} publishers, ${fmt(all.filter((d) => d.bulk).length)} launching in bulk</span></div>
<div class="card scroll">${rows.length ? `<table><thead><tr><th>publisher</th><th></th><th class="n">launched in 30 days</th><th class="n">in catalog</th><th class="n">most users</th><th>newest</th></tr></thead><tbody>${rows.join("")}</tbody></table>` : "<p class='meta'>None yet: publishers are recorded from the first scan after this page was added.</p>"}</div>`;
}

export async function devPage(c: Ctx) {
  const { app, esc, fmt } = c;
  const id = new URLSearchParams(location.search).get("id") ?? "";
  const d = (await devs(c)).find((x) => x.id === id);
  document.title = `${d?.name || "Publisher"} · Nichedawn`;
  if (!d) return void (app.innerHTML = `<h1>Publisher</h1><p class="meta">Fewer than two of this publisher's extensions are in the catalog. <a href="/devs">All publishers</a></p>`);
  const rows = d.items.map((i) => `<tr><td><a href="${storePage(i.id)}">${esc(i.name)}</a></td><td class="n">${fmt(i.users)}</td><td class="mono">${iso(i.created)}</td></tr>`);
  app.innerHTML = `<h1>${esc(d.name || d.id)} ${d.bulk ? chip("s-suspected-spam", "Bulk launches") : ""}</h1>
<p class="sub">${fmt(d.items.length)} extension(s) in the catalog, ${d.recent} launched in the last 30 days. ${NOTE} <a href="/devs">All publishers</a></p>
<div class="card scroll"><table><thead><tr><th>extension</th><th class="n">users</th><th>launched</th></tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
}

const KIND: Record<Alert["kind"], [string, string]> = { GO: ["v-go", "GO"], WATCH: ["v-watch", "WATCH"], delisted: ["s-new", "Delisted"], stale: ["s-heating", "Stale leader"], low_rating: ["s-crowded", "Low-rated leader"] };

export async function weekPage({ app, esc, fmt, loadJson }: Ctx) {
  const w = await loadJson<Weekly | null>("/data/weekly.json").catch(() => null);
  document.title = "This week · Nichedawn";
  if (!w) return void (app.innerHTML = "<h1>This week</h1><p class='meta'>No finished scan yet.</p>");
  const term = (t: string) => `<a class="t" href="/term?t=${q(t)}">${esc(t)}</a>`;
  const table = (head: string, rows: string[], none: string) => (rows.length ? `<div class="card scroll"><table><thead><tr>${head}</tr></thead><tbody>${rows.join("")}</tbody></table></div>` : `<div class="card"><p class="meta">${none}</p></div>`);
  app.innerHTML = `<h1>This week</h1>
<p class="sub">${w.from} to ${w.to}, from ${w.days} scan(s).</p>
<div class="tiles">${([[fmt(w.new_extensions), "new extensions"], [fmt(w.delisted), "left the store"], [w.terms.length, "terms became GO or WATCH"], [w.openings.length, "openings"]] as [string | number, string][])
    .map(([v, l]) => `<div class="tile"><div class="v">${v}</div><div class="l">${l}</div></div>`).join("")}</div>
<h2>New terms</h2>
${table("<th>day</th><th>verdict</th><th>term</th><th class='n'>score</th><th>why</th>", w.terms.map((a) => `<tr><td class="mono">${a.day}</td><td>${chip(...KIND[a.kind])}</td><td>${term(a.term)}</td><td class="n">${a.score ?? ""}</td><td>${esc(a.text)}</td></tr>`), "No term became GO or WATCH this week.")}
<h2>Heating up</h2>

${table("<th>term</th><th class='n'>leader users, start</th><th class='n'>now</th><th class='n'>gain</th><th class='n'>days checked</th>", w.heating.map((h) => `<tr><td>${term(h.term)}</td><td class="n">${fmt(h.from)}</td><td class="n">${fmt(h.to)}</td><td class="n">+${fmt(h.gain)}</td><td class="n">${h.days}</td></tr>`), "No leader gained users this week.")}
<h2>Openings</h2>
${table("<th>day</th><th>signal</th><th>term</th><th>what happened</th>", w.openings.map((a) => `<tr><td class="mono">${a.day}</td><td>${chip(...KIND[a.kind])}</td><td>${a.term ? term(a.term) : ""}</td><td>${esc(a.text)}</td></tr>`), "No opening this week.")}`;
}

/** /record: what became of every term the scan flagged, and what launching late costs. Nothing on it is picked by hand. */
export async function recordPage({ app, esc, fmt, loadJson }: Ctx) {
  const [r, p] = await Promise.all([
    loadJson<TrackRecord | null>("/data/record.json").catch(() => null),
    loadJson<Payoff | null>("/data/index/payoff.json").catch(() => null),
  ]);
  document.title = "Track record · Nichedawn";
  const head = `<h1>Track record</h1>
<p class="sub" title="A term is listed from the first day the scan called it GO or WATCH and is read again 7, 30 and 90 days later, whether it grew or not. The count is the users of its biggest new extension.">Every term flagged here, and what became of it.</p>`;
  const band = (b: Payoff["bands"][number]) => (b.to === null ? `${b.from}+ days` : b.from === b.to ? `day ${b.from}` : `day ${b.from} to ${b.to}`);
  const pay = p && p.bands.some((b) => b.n) ? `<h2>What launching late costs</h2>
<div class="card scroll"><table><thead><tr><th>launched after the first entrant</th><th class="n">extensions</th><th class="n">median users</th><th class="n">median users per day</th><th class="n">reached 1,000</th></tr></thead>
<tbody>${p.bands.map((b) => `<tr><td>${band(b)}</td><td class="n">${fmt(b.n)}</td><td class="n">${b.n ? fmt(b.median_users) : ""}</td><td class="n">${b.n ? b.median_pace : ""}</td><td class="n">${b.n ? `${Math.round((100 * b.k1) / b.n)}%` : ""}</td></tr>`).join("")}</tbody></table>
<p class="meta">From ${fmt(p.waves)} wave(s) in the scan of ${p.day}: terms with two or more new extensions and no 10,000+ one. Extensions younger than a week are left out.</p></div>` : "";
  if (!r) return void (app.innerHTML = `${head}${pay}<div class="card"><p>No term has been flagged yet.</p></div>`);
  const cell = (c: Checkpoint, k: "k1" | "k10") => (c.measured ? `${c[k]} of ${c.measured}` : "");
  const line = (v: "GO" | "WATCH") => r.checkpoints[v].map((c) => `<tr><td>${chip(v === "GO" ? "v-go" : "v-watch", v)}</td><td class="n">${c.days} days</td><td class="n">${c.due ? `${c.measured} of ${c.due}` : ""}</td>
<td class="n">${cell(c, "k1")}</td><td class="n">${cell(c, "k10")}</td><td class="n">${c.measured ? fmt(c.median) : ""}</td></tr>`).join("");
  const any = [...r.checkpoints.GO, ...r.checkpoints.WATCH].some((c) => c.measured);
  const at = (o: TrackRecord["rows"][number], h: number) => (o.at[h] === undefined ? "" : fmt(o.at[h]));
  app.innerHTML = `${head}
<div class="tiles">${([[fmt(r.flagged), "terms flagged"], [r.from, "first flag"], [fmt(r.rows.filter((o) => o.now >= 1000 && o.users < 1000).length), "grew past 1,000 users since"], [fmt(r.rows.filter((o) => o.taken).length), "now taken (10,000+)"]] as [string, string][])
    .map(([v, l]) => `<div class="tile"><div class="v">${v}</div><div class="l">${l}</div></div>`).join("")}</div>
<h2>After 7, 30 and 90 days</h2>
<div class="card scroll"><table><thead><tr><th>flagged as</th><th class="n">after</th><th class="n">read again</th><th class="n">leader at 1,000+</th><th class="n">leader at 10,000+</th><th class="n">median leader users</th></tr></thead><tbody>${line("GO")}${line("WATCH")}</tbody></table>
${any ? "" : `<p class="meta">The first flags are from ${r.from}; the 7-day readings start a week after that.</p>`}</div>
${pay}
<h2>Every flagged term</h2>
<div class="card scroll"><table><thead><tr><th>flagged</th><th>as</th><th>term</th><th class="n">leader users then</th><th class="n">after 7 days</th><th class="n">30</th><th class="n">90</th><th class="n">latest</th></tr></thead>
<tbody>${r.rows.slice(0, 500).map((o) => `<tr><td class="mono">${o.day}</td><td>${chip(o.verdict === "GO" ? "v-go" : "v-watch", o.verdict)}</td><td><a class="t" href="/term?t=${q(o.term)}">${esc(o.term)}</a></td>
<td class="n">${fmt(o.users)}</td><td class="n">${at(o, 7)}</td><td class="n">${at(o, 30)}</td><td class="n">${at(o, 90)}</td><td class="n" title="${o.now_day}">${fmt(o.now)}</td></tr>`).join("")}</tbody></table></div>`;
}
