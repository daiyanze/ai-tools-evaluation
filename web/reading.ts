/**
 * Verdict first: what a page says about a term before it shows any data.
 *
 * A reading is one call (Build now, Watch, Skip), one sentence that says why, and three signs kept
 * apart on purpose: is anyone asking (demand), how weak is what exists (room), is it still early
 * (timing). A single blended number hides which of the three is the problem, so none is shown.
 * The call is the scan's own verdict, the same one the track record scores later. No DOM in this file.
 */
import type { Brief } from "../src/brief";
import { GAP, JUDGE as J } from "../src/config";
import type { Payoff, PayoffBand } from "../src/record";
import { daysLeft, type Term } from "./model";

/** 0 = none, 3 = strong. Three steps, because the store's rounded user counts carry no more than that. */
export type Level = 0 | 1 | 2 | 3;
export interface Sign { key: "demand" | "room" | "timing"; label: string; level: Level; fact: string }
export interface Reading {
  call: "Build now" | "Watch" | "Skip";
  tone: "go" | "watch" | "skip";
  why: string;
  signs: [Sign, Sign, Sign];
}

/** What a reading is made from, whether it comes from a row of judged.csv or from a brief. */
export interface Evidence {
  verdict: string;
  entrants: number;
  leaderUsers: number;
  /** users the leader gains a day */
  pace: number;
  /** relevant extensions with 10,000+ users */
  big: number;
  /** days left to be early; null when nobody has entered */
  left: number | null;
  /** weak points of the leader seen in the store data; null when no brief was read */
  weak: number | null;
  crowded: boolean;
  spam: boolean;
}

const n = (v: number) => Math.round(v).toLocaleString("en-US");
const days = (v: number) => `${n(v)} day${v === 1 ? "" : "s"}`;

export function evidenceOfTerm(t: Term, b?: Brief | null): Evidence {
  return {
    verdict: t.verdict, entrants: t.entrants, leaderUsers: t.leaderUsers, pace: t.pace, big: t.big, left: daysLeft(t),
    weak: b ? b.weak.length : null, crowded: t.status === "Crowded", spam: t.status === "Suspected spam",
  };
}

export function evidenceOfBrief(b: Brief): Evidence {
  const lead = b.rivals[0];
  return {
    verdict: b.verdict, entrants: b.entrants, leaderUsers: lead?.users ?? 0,
    // briefs written before the scan kept the pace: the leader's users over its age
    pace: b.pace ?? (b.entrants && lead?.age ? lead.users / Math.max(lead.age, 1) : 0),
    big: b.big ?? b.rivals.filter((r) => r.users >= J.takenUsers).length,
    left: b.days_left, weak: b.weak.length,
    crowded: b.entrants >= J.crowdedEntrants || b.reasons.startsWith("crowded"), spam: b.reasons.startsWith("spam pattern"),
  };
}

export function reading(e: Evidence): Reading {
  const some = e.entrants > 0;
  const demand: Sign = {
    key: "demand", label: "Demand",
    level: !some ? 0 : e.pace >= J.leaderPace ? 3 : e.pace >= J.followerPace || e.leaderUsers >= J.minSignalUsers ? 2 : 1,
    fact: !some ? "no extension yet" : e.pace >= 1 ? `+${n(e.pace)} users a day` : "leader not growing",
  };
  const room: Sign = {
    key: "room", label: "Room",
    level: e.big > 0 || e.spam ? 0 : e.crowded ? 1 : e.leaderUsers < GAP.minUsers ? 3 : e.leaderUsers < J.crowdedLeader || (e.weak ?? 0) >= 2 ? 2 : 1,
    fact: e.big > 0 ? `${n(e.big)} with 10,000+ users` : e.spam ? "spam listings" : !some ? "nobody there" : `biggest has ${n(e.leaderUsers)} users`,
  };
  const left = e.left ?? 0;
  const timing: Sign = {
    key: "timing", label: "Timing",
    level: !some || left <= 0 ? 0 : left <= 3 ? 1 : left <= 7 ? 2 : 3,
    fact: !some ? "no wave yet" : left > 0 ? `${days(left)} left` : "window closed",
  };

  const call: Reading["call"] = e.verdict === "GO" ? "Build now" : e.verdict === "WATCH" ? "Watch" : "Skip";
  const tone: Reading["tone"] = e.verdict === "GO" ? "go" : e.verdict === "WATCH" ? "watch" : "skip";
  let why: string;
  if (call === "Build now") why = `People are installing, the biggest one is still small, and ${days(left)} are left.`;
  else if (call === "Watch") {
    why = demand.level <= 1 ? "Early and open, but demand is not proven yet."
      : timing.level <= 1 ? "There is demand, but little time is left."
      : "Promising, but one more scan should confirm it.";
  } else {
    why = !some ? "Nobody has built for this term, so there is nothing to measure."
      : e.big > 0 ? "An extension with 10,000+ users already owns this term."
      : e.spam ? "Many near-identical listings with almost no users."
      : e.crowded ? "Ten or more extensions already share this term."
      : left <= 0 ? "The early window has closed: later copies usually stay small."
      : "Too little is happening here to act on.";
  }
  return { call, tone, why, signs: [demand, room, timing] };
}

/** The past launches that were as late as a launch `lag` days after a term's first extension. */
export function lateBand(p: Payoff | null | undefined, lag: number | null): PayoffBand | null {
  if (!p || lag === null) return null;
  return p.bands.find((b) => lag >= b.from && (b.to === null || lag <= b.to)) ?? null;
}

/** Fewer past launches than this say nothing about the odds. */
export const MIN_ODDS = 5;

/** "5–14 days", "15+ days", "0–1 days": how late the launches of a band were. */
export const bandText = (b: PayoffBand) => (b.to === null ? `${b.from}+ days` : b.from === b.to ? days(b.from) : `${b.from}–${b.to} days`);
