/**
 * The home page (/): for someone who has never seen the site. It answers "what should I build today?"
 * with the three best terms of the latest scans, each in plain words, and one button that copies a
 * prompt to start building. Everything else on the site is one link away, not in the way.
 */
import { JUDGE as J } from "../src/config";
import { prototypePrompt } from "../src/brief";
import type { DayMeta } from "../src/types";
import { copyWhenReady, loadBrief } from "./brief";
import { daysLeft, hasPrefs, NO_PREFS, pickToday, plain, prefsFromText, prefsToText, termsFromCsv, type DayTerms, type Pick3, type Prefs } from "./model";
import type { Ctx } from "./terms";

const q = encodeURIComponent;
const cls = (s: string) => "s-" + s.toLowerCase().replace(/\s+/g, "-");
/** How many past scans may fill the three places when the newest has fewer good terms. */
const LOOK_BACK = 7;

export async function homePage({ app, esc, fmt, loadJson }: Ctx) {
  document.title = "Nichedawn: what to build today";
  const days = await loadJson<Record<string, DayMeta>>("/data/index/days.json");
  const ds = Object.keys(days).sort().reverse().slice(0, LOOK_BACK);
  const head = `<div class="hero"><h1>What to build today</h1><p class="sub">New Chrome Web Store search terms that are still open.</p></div>`;
  if (!ds.length) return void (app.innerHTML = head + "<p class='meta'>No finished scan yet.</p>");

  const loaded: DayTerms[] = (await Promise.all(ds.map(async (day) => {
    const r = await fetch(`/data/runs/${day}/judged.csv`).catch(() => null);
    return r?.ok ? { day, terms: termsFromCsv(await r.text()) } : null;
  }))).filter((d): d is DayTerms => !!d);
  let prefs: Prefs = { ...NO_PREFS };
  try { prefs = prefsFromText(localStorage.getItem("prefs")); } catch { /* private mode: no saved choice */ }
  // The products a visitor can say they know: the ones today's buildable terms are about, most terms first.
  const known = new Map<string, number>();
  for (const d of loaded) for (const t of d.terms) if (t.theme !== "Other" && t.entrants > 0 && (t.status === "New" || t.status === "Heating")) known.set(t.theme, (known.get(t.theme) ?? 0) + 1);
  const themes = [...known].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 8).map(([n]) => n);
  prefs.themes = prefs.themes.filter((t) => themes.includes(t));
  const TIME: [number, string][] = [[0, "Any"], [2, "A weekend"], [7, "A week"]];
  const RIVALS: [number, string][] = [[Infinity, "Any"], [1, "≤ 1"], [5, "≤ 5"]];
  const latest = ds[0], total = loaded[0]?.day === latest ? loaded[0].terms.length : 0;

  const card = (t: Pick3, i: number) => {
    const p = plain(t), left = daysLeft(t) ?? 0;
    return `<article class="card pick${t.open ? "" : " shut"}${t.fits ? " fit" : ""}" data-term="${esc(t.term)}" title="${esc(p.now)} ${esc(p.window)}">
<div class="pickhead"><span class="rank mono">${i + 1}</span><h2><a href="/term?t=${q(t.term)}">${esc(t.term)}</a></h2><span class="chipst ${cls(t.status)}"><i></i>${t.status}</span></div>
<div class="left"><b class="mono">${t.open ? left : "0"}</b><span>${t.open ? `day${left === 1 ? "" : "s"} left` : "days left · window closed"}</span></div>
<div class="wbar" role="img" aria-label="${left} of ${J.lateDays} days left"><i style="width:${(100 * left) / J.lateDays}%"></i></div>
<dl class="facts"><div><dt>extensions</dt><dd class="mono">${fmt(t.entrants)}</dd></div><div><dt>top users</dt><dd class="mono">${fmt(t.leaderUsers)}</dd></div><div><dt>per day</dt><dd class="mono">${t.pace ? "+" + fmt(t.pace) : "0"}</dd></div></dl>
<div class="acts"><button type="button" class="${t.open ? "primary " : ""}copy">Copy prompt</button><a class="btn" href="/term?t=${q(t.term)}">Brief</a><span class="meta small note" aria-live="polite">${t.fits ? `<span class="moved">for you</span> ` : ""}${t.day === latest ? "" : `scan ${t.day.slice(5)}`}</span></div></article>`;
  };

  app.innerHTML = `${head}
<div class="fbar rows prefs" role="group" aria-label="Pick for me">
${themes.length ? `<div class="frow"><span class="lab">I know</span><span class="fgroup">${themes.map((n) => `<button type="button" class="pill" data-theme="${esc(n)}">${esc(n)}</button>`).join("")}</span></div>` : ""}
<div class="frow"><span class="lab" title="How long you need to build: picks with at least that many days left come first">Time</span><span class="fgroup">${TIME.map(([v, n]) => `<button type="button" class="pill" data-time="${v}">${n}</button>`).join("")}</span>
<span class="lab" title="The most extensions you are willing to be up against">Rivals</span><span class="fgroup">${RIVALS.map(([v, n]) => `<button type="button" class="pill" data-rivals="${v}">${n}</button>`).join("")}</span>
<span class="right"><span id="hfit" class="meta small mono" aria-live="polite"></span><button type="button" id="hreset">Reset</button></span></div></div>
<div id="picks"></div>
<ol class="flow" aria-label="How to use a pick"><li>Pick a term</li><li>Copy the prompt</li><li>Paste into Claude Code or Cursor</li></ol>
<div class="fbar"><form id="hcheck" class="acts grow"><input type="search" id="hq" placeholder="Check your own idea, e.g. youtube transcript export" aria-label="A term to check" required><button type="submit">Check</button></form>
<span class="right"><a class="btn" href="/terms">All ${total ? fmt(total) + " " : ""}terms</a><a class="btn" href="/week">This week</a></span></div>`;

  const box = document.getElementById("picks")!;
  function draw() {
    const picks = pickToday(loaded, 3, prefs);
    box.innerHTML = picks.length ? `<div class="picks">${picks.map(card).join("")}</div>` : `<div class="card"><p><b>Nothing new and open today.</b> Check an idea of your own below.</p></div>`;
    app.querySelectorAll<HTMLElement>("[data-theme]").forEach((b) => b.setAttribute("aria-pressed", String(prefs.themes.includes(b.dataset.theme!))));
    app.querySelectorAll<HTMLElement>("[data-time]").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.time) === prefs.needDays)));
    app.querySelectorAll<HTMLElement>("[data-rivals]").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.rivals) === prefs.maxRivals)));
    (document.getElementById("hreset") as HTMLButtonElement).disabled = !hasPrefs(prefs);
    document.getElementById("hfit")!.textContent = hasPrefs(prefs) ? `${picks.filter((t) => t.fits).length} of ${picks.length} match` : "";
    app.querySelectorAll<HTMLElement>(".pick").forEach((el) => {
      const btn = el.querySelector<HTMLButtonElement>(".copy")!, note = el.querySelector<HTMLElement>(".note")!, term = el.dataset.term!;
      btn.onclick = async () => {
        btn.disabled = true;
        note.textContent = "…";
        const got = loadBrief(term, loadJson);
        const prompt = got.then((g) => { if ("error" in g) throw new Error(g.error); return prototypePrompt(g.brief); });
        try {
          await copyWhenReady(prompt);
          note.textContent = "Copied";
        } catch {
          const g = await got.catch((e) => ({ error: String(e) }));
          // the brief could not be had, or the browser gave no clipboard: the brief page has the prompt in full
          note.textContent = "error" in g ? "No brief yet" : "Copy blocked: open the brief";
          note.title = "error" in g ? g.error : "The browser gave no clipboard access. The brief page has the prompt in full.";
        }
        btn.disabled = false;
      };
    });
  }
  const set = (change: () => void) => {
    change();
    try { localStorage.setItem("prefs", prefsToText(prefs)); } catch { /* lasts for this visit */ }
    draw();
  };
  app.querySelectorAll<HTMLElement>("[data-theme]").forEach((b) => (b.onclick = () => set(() => { const t = b.dataset.theme!; prefs.themes = prefs.themes.includes(t) ? prefs.themes.filter((x) => x !== t) : [...prefs.themes, t]; })));
  app.querySelectorAll<HTMLElement>("[data-time]").forEach((b) => (b.onclick = () => set(() => { prefs.needDays = Number(b.dataset.time); })));
  app.querySelectorAll<HTMLElement>("[data-rivals]").forEach((b) => (b.onclick = () => set(() => { prefs.maxRivals = Number(b.dataset.rivals); })));
  document.getElementById("hreset")!.onclick = () => set(() => { prefs = { ...NO_PREFS }; });
  draw();
  (document.getElementById("hcheck") as HTMLFormElement).onsubmit = (e) => {
    e.preventDefault();
    const v = (document.getElementById("hq") as HTMLInputElement).value.trim();
    if (v) { history.pushState(null, "", `/check?t=${q(v)}`); dispatchEvent(new PopStateEvent("popstate")); }
  };
}
