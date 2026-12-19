import type { PayoffBand } from "../src/record";
import { bandText, mustMet, MIN_ODDS, type Check, type Reading } from "./reading";

/**
 * Small shared page parts.
 *
 * Pages explain themselves through layout, numbers and labels, not paragraphs. What a page still needs to
 * say in words (a definition, a caveat) goes behind this "?" button next to the heading: one click away
 * for the person who wants it, out of the way for everyone else.
 */
export const help = (html: string) => `<details class="help"><summary aria-label="About this page" title="About this page">?</summary><div>${html}</div></details>`;


const LEVEL = ["none", "weak", "fair", "strong"];

/** The call of a reading, as the one loud thing on a card. */
export const callHtml = (r: Reading) => `<span class="call c-${r.tone}">${r.call}</span>`;

/** The three signs of a reading, side by side: a three-step meter and one fact each. */
export const signsHtml = (r: Reading, esc: (s: unknown) => string) => `<dl class="signs">${r.signs.map((s) =>
  `<div class="sign l${s.level}"><dt>${s.label}</dt><dd><span class="seg3" role="img" aria-label="${LEVEL[s.level]}"><i></i><i></i><i></i></span><b>${esc(s.fact)}</b></dd></div>`).join("")}</dl>`;

/** What became of past launches that were this late: the reference class next to the call. */
export function oddsHtml(b: PayoffBand | null, fmt: (n: number) => string): string {
  if (!b || b.n < MIN_ODDS) return `<p class="odds none"><span>Too few past launches this late to give odds yet.</span><a href="/record">Track record</a></p>`;
  return `<p class="odds"><b class="mono">${fmt(b.k1)} of ${fmt(b.n)}</b><span>launches ${bandText(b)} after the first reached 1,000 users</span><a href="/record">Track record</a></p>`;
}

const MARK = (c: Check) => (c.ok === null ? ["na", "–", "not measured"] : c.ok ? ["yes", "✓", "met"] : ["no", "✕", "not met"]);

/**
 * The start checklist. In full: one row per check with what was measured and what it takes.
 * Compact: the six marks on one line, the numbers one hover away.
 */
export function checksHtml(cs: Check[], esc: (s: unknown) => string, compact = false): string {
  const { met, of } = mustMet(cs);
  const sum = `<span class="cksum${met === of ? " all" : ""}"><b class="mono">${met} of ${of}</b> must-haves</span>`;
  if (compact) return `<div class="checks compact">${sum}${cs.map((c) => { const [k, m, t] = MARK(c); return `<span class="ck ${k}${c.must ? "" : " bonus"}" title="${esc(c.fact)} (needs ${esc(c.need)})"><i aria-label="${t}">${m}</i>${c.label}</span>`; }).join("")}</div>`;
  const row = (c: Check) => { const [k, m, t] = MARK(c); return `<li class="ck ${k}"><i aria-label="${t}">${m}</i><b>${c.label}</b><span class="cf">${esc(c.fact)}</span><span class="cn">${esc(c.need)}</span></li>`; };
  return `<div class="checks">${sum}<ul>${cs.filter((c) => c.must).map(row).join("")}</ul><span class="lab">Better still</span><ul>${cs.filter((c) => !c.must).map(row).join("")}</ul></div>`;
}
