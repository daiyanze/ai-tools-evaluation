/**
 * Pages and blocks added around the scan's own pages: the instant check (/check), alerts and data
 * (/export), and the openings block of a day page.
 */
import type { Alert } from "../src/alerts";
import type { CheckResult } from "../src/live";
import type { DayData, DayMeta, Gap } from "../src/types";
import type { Ctx } from "./terms";

const q = encodeURIComponent;
const storePage = (id: string) => `https://chromewebstore.google.com/detail/x/${id}`;
const chip = (cls: string, label: string) => `<span class="chipst ${cls}"><i></i>${label}</span>`;
const GAP_LABEL: Record<Gap["kind"], [string, string]> = { delisted: ["s-new", "Delisted"], stale: ["s-heating", "Stale leader"] };

/** Openings of one day: terms whose biggest extension left the store or stopped being updated. */
export function gapsBlock(d: DayData, { esc, fmt }: Pick<Ctx, "esc" | "fmt">): string {
  const gaps = d.gaps ?? [];
  if (!gaps.length) return "";
  const rows = gaps.map((g) => `<tr><td>${chip(...GAP_LABEL[g.kind])}</td><td>${g.term ? `<a class="t" href="/check?t=${q(g.term)}">${esc(g.term)}</a>` : "<span class='meta'>no checked term</span>"}</td>
<td><a href="${storePage(g.id)}">${esc(g.name)}</a></td><td class="n">${fmt(g.users)}</td><td>${g.kind === "stale" ? `no update for ${fmt(g.days)} days` : "left the store since the last snapshot"}</td></tr>`);
  return `<h2>Openings</h2>
<p class="sub">The biggest extension of a term left the store, or has had no update for a year. Only extensions the scan has read can show up here. <a href="/data/runs/${d.day}/gaps.json">gaps.json</a></p>
<div class="card scroll"><table><thead><tr><th>signal</th><th>term</th><th>extension</th><th class="n">users</th><th>what happened</th></tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
}

/** /check: type a term, get the scan's verdict for it now. The term lives in the address (?t=). */
export async function checkPage({ app, esc, fmt }: Ctx) {
  const t0 = new URLSearchParams(location.search).get("t") ?? "";
  document.title = "Check a term · Nichedawn";
  app.innerHTML = `<h1>Check a term</h1>
<p class="sub">Judges any term with the rules of the daily scan: the extensions that have every word of it in their name, how new they are and how fast they grow.</p>
<form class="fbar" id="cf"><label for="ct">Term</label><input type="search" id="ct" name="t" maxlength="60" placeholder="claude export" required value="${esc(t0)}" style="flex:1;min-width:12rem">
<button type="submit">Check</button></form><div id="cr" aria-live="polite"></div>`;
  const out = document.getElementById("cr")!, input = document.getElementById("ct") as HTMLInputElement;

  async function run(term: string) {
    out.innerHTML = `<p class="loading">Reading the store… this can take up to a minute the first time a term is checked.</p>`;
    let r: CheckResult & { error?: string };
    try {
      r = await (await fetch(`/api/check?term=${q(term)}`)).json();
    } catch (e) {
      return void (out.innerHTML = `<p class="err">The check failed: ${esc(e)}</p>`);
    }
    if (r.error) return void (out.innerHTML = `<p class="err">${esc(r.error)}</p>`);
    const v = r.verdict;
    const notes: string[] = [];
    if (!r.matched) notes.push("No extension in the store has every word of this term in its name.");
    if (r.partial) notes.push(`A first look only: ${fmt(r.counted)} of ${fmt(r.matched)} matching extensions were counted${r.failed ? ` (${r.failed} pages could not be read)` : ""}. A broad term needs more words.`);
    if (r.gap) notes.push(`Opening: ${esc(r.gap.name)} (${fmt(r.gap.users)} users) has had no update for ${fmt(r.gap.days)} days.`);
    const rows = r.rows.map((x) => `<tr><td><a href="${storePage(x.id)}">${esc(x.name)}</a></td><td class="n">${fmt(x.users)}</td><td class="n">${x.age ?? ""}</td><td class="n">${x.updated_days ?? ""}</td></tr>`);
    out.innerHTML = `<div class="card term"><h3>${chip("v-" + v.verdict.toLowerCase(), v.verdict)}${esc(r.term)}
<span class="meta">score ${v.score} · <a href="https://chromewebstore.google.com/search/${q(r.term)}">store search</a> · <a href="/trends?t=${q(r.term)}">trend</a></span></h3>
<p class="why">${esc(v.reasons)}</p>${notes.map((n) => `<p class="meta">${n}</p>`).join("")}
<p class="meta">${fmt(r.matched)} extension(s) with the term in their name, ${fmt(v.entrants)} launched in the last 120 days. Name list of ${esc(r.day || "n/a")}; ${fmt(r.read)} store page(s) read now.</p></div>
${rows.length ? `<h2>Biggest extensions with this term</h2><div class="card scroll"><table><thead><tr><th>extension</th><th class="n">users</th><th class="n">days since launch</th><th class="n">days since update</th></tr></thead><tbody>${rows.join("")}</tbody></table></div>` : ""}`;
  }

  (document.getElementById("cf") as HTMLFormElement).onsubmit = (e) => {
    e.preventDefault();
    const term = input.value.trim();
    if (!term) return;
    history.replaceState(null, "", `/check?t=${q(term)}`);
    void run(term);
  };
  if (t0) void run(t0);
  else input.focus();
}

const ALERT_CHIP: Record<Alert["kind"], [string, string]> = { GO: ["v-go", "GO"], WATCH: ["v-watch", "WATCH"], ...GAP_LABEL };

/** /export: how to follow the scan (feed, Slack, e-mail, MCP) and every file that can be downloaded. */
export async function exportPage({ app, esc, loadJson }: Ctx) {
  const [alerts, days] = await Promise.all([loadJson<Alert[]>("/data/feed.json"), loadJson<Record<string, DayMeta>>("/data/index/days.json")]);
  const ds = Object.keys(days).sort().reverse();
  const o = location.origin;
  document.title = "Alerts and data · Nichedawn";
  const files = (d: string) => ["day.json", "judged.csv", "report.csv", "new.csv", "gaps.json", "summary.md"].map((f) => `<a href="/data/runs/${d}/${f}">${f}</a>`).join(" · ");
  const arows = alerts.slice(0, 60).map((a) => `<tr><td class="mono">${a.day}</td><td>${chip(...ALERT_CHIP[a.kind])}</td><td>${a.term ? `<a class="t" href="/trends?t=${q(a.term)}">${esc(a.term)}</a>` : ""}</td><td>${esc(a.text)}</td></tr>`);
  app.innerHTML = `<h1>Alerts and data</h1>
<p class="sub">Follow the scan without opening this site, or take the data somewhere else. Everything here needs the site's password.</p>
<h2>Alerts</h2>
<div class="card"><p>An alert is a term that became GO or WATCH, or a new opening (a leader delisted or gone stale), compared with the day before.</p>
<p><b>Feed</b>: <a href="/feed.xml" target="_blank">${esc(o)}/feed.xml</a> (Atom, last 30 days). Give your reader the password as HTTP Basic, any user name.</p>
<p><b>Slack and e-mail</b>: sent once a day after the scan when the repository has the secrets <code>SLACK_WEBHOOK_URL</code>, or <code>RESEND_API_KEY</code> with <code>ALERT_EMAIL_FROM</code> and <code>ALERT_EMAIL_TO</code>.</p></div>
<h2>Latest alerts</h2>
<div class="card scroll">${arows.length ? `<table><thead><tr><th>day</th><th>kind</th><th>term</th><th>why</th></tr></thead><tbody>${arows.join("")}</tbody></table>` : "<p class='meta'>Nothing yet.</p>"}</div>
<h2>Downloads</h2>
<div class="card"><p><a href="/data/export/terms.csv">terms.csv</a>: every checked term on every day (entrants, their users, leader users, verdict, score).</p>
<p><a href="/data/index/days.json">days.json</a> · <a href="/data/index/terms.json">terms.json</a> · <a href="/data/feed.json">feed.json</a></p>
<table><thead><tr><th>day</th><th>files</th></tr></thead><tbody>${ds.slice(0, 30).map((d) => `<tr><td class="mono"><a href="/day/${d}">${d}</a></td><td>${files(d)}</td></tr>`).join("")}</tbody></table></div>
<h2>For AI assistants (MCP)</h2>
<div class="card"><p>An MCP server at <code>${esc(o)}/mcp</code> (HTTP) lets an assistant list days, read a day's terms and openings, read a term's history and alerts, and run the instant check. Send the password as <code>Authorization: Bearer &lt;password&gt;</code>.</p>
<pre class="mono" style="white-space:pre-wrap">claude mcp add --transport http nichedawn ${esc(o)}/mcp --header "Authorization: Bearer YOUR_PASSWORD"</pre></div>`;
}
