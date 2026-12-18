/**
 * The home page (/): for someone who has never seen the site. It answers "what should I build today?"
 * with the three best terms of the latest scans, each in plain words, and one button that copies a
 * prompt to start building. Everything else on the site is one link away, not in the way.
 */
import { JUDGE as J } from "../src/config";
import { prototypePrompt } from "../src/brief";
import type { DayMeta } from "../src/types";
import { copyWhenReady, loadBrief } from "./brief";
import { daysLeft, pickToday, plain, termsFromCsv, type DayTerms, type Pick3 } from "./model";
import type { Ctx } from "./terms";

const q = encodeURIComponent;
const cls = (s: string) => "s-" + s.toLowerCase().replace(/\s+/g, "-");
/** How many past scans may fill the three places when the newest has fewer good terms. */
const LOOK_BACK = 7;

export async function homePage({ app, esc, fmt, loadJson }: Ctx) {
  document.title = "Nichedawn: what to build today";
  const days = await loadJson<Record<string, DayMeta>>("/data/index/days.json");
  const ds = Object.keys(days).sort().reverse().slice(0, LOOK_BACK);
  const head = `<div class="hero"><h1>What to build today</h1>
<p class="sub">Every morning Nichedawn finds search terms that just appeared in the Chrome Web Store and that few extensions serve yet. The first good extension for a new term takes most of its installs, so being early is the whole game. These are the best openings right now.</p></div>`;
  if (!ds.length) return void (app.innerHTML = head + "<p class='meta'>No finished scan yet.</p>");

  const loaded: DayTerms[] = (await Promise.all(ds.map(async (day) => {
    const r = await fetch(`/data/runs/${day}/judged.csv`).catch(() => null);
    return r?.ok ? { day, terms: termsFromCsv(await r.text()) } : null;
  }))).filter((d): d is DayTerms => !!d);
  const picks = pickToday(loaded);
  const latest = ds[0], total = loaded[0]?.day === latest ? loaded[0].terms.length : 0;

  const card = (t: Pick3, i: number) => {
    const p = plain(t), left = daysLeft(t) ?? 0;
    return `<article class="card pick" data-term="${esc(t.term)}">
<div class="pickhead"><span class="rank mono">${i + 1}</span><h2><a href="/term?t=${q(t.term)}">${esc(t.term)}</a></h2><span class="chipst ${cls(t.status)}"><i></i>${t.status}</span></div>
<p class="now">${esc(p.now)}</p>
<div class="window${t.open ? "" : " shut"}"><div class="wbar" role="img" aria-label="${left} of ${J.lateDays} days left"><i style="width:${(100 * left) / J.lateDays}%"></i></div><p><b>${esc(p.window)}</b></p></div>
<dl class="facts"><div><dt>extensions</dt><dd class="mono">${fmt(t.entrants)}</dd></div><div><dt>biggest has</dt><dd class="mono">${fmt(t.leaderUsers)}</dd></div><div><dt>gains a day</dt><dd class="mono">${t.pace ? "+" + fmt(t.pace) : "0"}</dd></div></dl>
<div class="acts"><button type="button" class="${t.open ? "primary " : ""}copy">Copy prototype prompt</button><a class="btn" href="/term?t=${q(t.term)}">See the brief</a></div>
<p class="meta small note" aria-live="polite">${t.day === latest ? "&nbsp;" : `From the scan of ${t.day}.`}</p></article>`;
  };

  app.innerHTML = `${head}
${picks.length ? `<div class="picks">${picks.map(card).join("")}</div>` : `<div class="card"><p><b>No term is worth starting today.</b> The latest scans found nothing that is both new and still open. That is normal on quiet days: come back tomorrow morning, or check an idea of your own below.</p></div>`}
${picks.length && picks.some((t) => !t.open) ? `<p class="meta small">Fewer than three terms are inside the early window right now, so the list is filled with the best ones that are past it.</p>` : ""}
<h2>From a term to a working extension</h2>
<ol class="steps"><li><b>Pick</b> a term above. Open its brief to see who is already there and what they leave open.</li>
<li><b>Copy the prototype prompt.</b> It carries the term, the rivals and the store's rules. Add one line on what makes yours different.</li>
<li><b>Paste it</b> into Claude Code, Cursor or another coding agent, and you have a first version the same day.</li></ol>
<div class="grid2 next"><div class="card"><h3>Have an idea of your own?</h3><p class="meta">See in a few seconds whether a term is still open.</p>
<form id="hcheck" class="acts"><input type="search" id="hq" placeholder="e.g. youtube transcript export" aria-label="A term to check" required><button type="submit">Check</button></form></div>
<div class="card"><h3>Want to choose for yourself?</h3><p class="meta">${total ? `The latest scan (${latest}) checked ${fmt(total)} terms.` : "Every term the scans have checked."} Filter them by status, score and theme, or look at this week's movers.</p>
<div class="acts"><a class="btn" href="/terms">Explore all terms</a><a class="btn" href="/week">This week</a></div></div></div>`;

  app.querySelectorAll<HTMLElement>(".pick").forEach((el) => {
    const btn = el.querySelector<HTMLButtonElement>(".copy")!, note = el.querySelector<HTMLElement>(".note")!, term = el.dataset.term!;
    btn.onclick = async () => {
      btn.disabled = true;
      note.textContent = "Getting the brief…";
      const got = loadBrief(term, loadJson);
      const prompt = got.then((g) => { if ("error" in g) throw new Error(g.error); return prototypePrompt(g.brief); });
      try {
        await copyWhenReady(prompt);
        note.textContent = "Copied. Paste it into Claude Code or Cursor, and add what makes yours different.";
      } catch {
        const g = await got.catch((e) => ({ error: String(e) }));
        // the brief could not be had, or the browser gave no clipboard: the brief page has the prompt in full
        if ("error" in g) note.textContent = `Could not get the brief: ${g.error}`;
        else note.innerHTML = `Could not reach the clipboard. <a href="/term?t=${q(term)}">Open the brief</a> and copy the prompt there.`;
      }
      btn.disabled = false;
    };
  });
  (document.getElementById("hcheck") as HTMLFormElement).onsubmit = (e) => {
    e.preventDefault();
    const v = (document.getElementById("hq") as HTMLInputElement).value.trim();
    if (v) { history.pushState(null, "", `/check?t=${q(v)}`); dispatchEvent(new PopStateEvent("popstate")); }
  };
}
