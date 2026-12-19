import type { PayoffBand } from "../src/record";
import { bandText, MIN_ODDS, type Reading } from "./reading";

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
