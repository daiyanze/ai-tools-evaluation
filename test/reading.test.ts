// Verdict first: the call, the sentence and the three signs a page shows before any data.
import { describe, expect, test } from "bun:test";
import type { Brief } from "../src/brief";
import type { Payoff } from "../src/record";
import { pickToday, type Term } from "../web/model";
import { bandText, evidenceOfBrief, lateBand, reading, type Evidence } from "../web/reading";

const ev = (o: Partial<Evidence> = {}): Evidence => ({ verdict: "GO", entrants: 2, leaderUsers: 400, pace: 120, big: 0, left: 9, weak: null, crowded: false, spam: false, ...o });
const levels = (e: Evidence) => reading(e).signs.map((s) => s.level);

describe("reading", () => {
  test("the call is the scan's verdict", () => {
    expect(reading(ev()).call).toBe("Build now");
    expect(reading(ev({ verdict: "WATCH" })).call).toBe("Watch");
    expect(reading(ev({ verdict: "SKIP" }))).toMatchObject({ call: "Skip", tone: "skip" });
  });

  test("demand, room and timing are read apart", () => {
    expect(levels(ev())).toEqual([3, 3, 3]);
    // people install, but the term is owned and late: only demand stays up
    expect(levels(ev({ verdict: "SKIP", leaderUsers: 52000, big: 1, left: 0 }))).toEqual([3, 0, 0]);
    // early and empty, nobody installing yet
    expect(levels(ev({ verdict: "WATCH", leaderUsers: 23, pace: 4.6, left: 6 }))).toEqual([1, 3, 2]);
    expect(levels(ev({ leaderUsers: 2000, pace: 15, left: 2 }))).toEqual([2, 2, 1]);
    expect(levels(ev({ crowded: true }))[1]).toBe(1);
  });

  test("each sign says one fact", () => {
    expect(reading(ev({ leaderUsers: 53, pace: 6.6, left: 1 })).signs.map((s) => s.fact)).toEqual(["+7 users a day", "biggest has 53 users", "1 day left"]);
    expect(reading(ev({ verdict: "SKIP", entrants: 0, leaderUsers: 0, pace: 0, left: null })).signs.map((s) => s.fact)).toEqual(["no extension yet", "nobody there", "no wave yet"]);
  });

  test("the sentence names what decides", () => {
    expect(reading(ev({ verdict: "WATCH", pace: 4, leaderUsers: 20 })).why).toContain("demand is not proven");
    expect(reading(ev({ verdict: "SKIP", big: 2 })).why).toContain("10,000+");
    expect(reading(ev({ verdict: "SKIP", left: 0 })).why).toContain("window has closed");
    expect(reading(ev({ verdict: "SKIP", entrants: 0, left: null })).why).toContain("nothing to measure");
  });

  test("a brief written before the scan kept the pace still reads", () => {
    const b = { verdict: "SKIP", reasons: "late", entrants: 1, days_left: 0, weak: ["x"], rivals: [{ users: 8000, age: 20 }] } as unknown as Brief;
    expect(evidenceOfBrief(b)).toMatchObject({ pace: 400, big: 0, leaderUsers: 8000, weak: 1 });
    expect(evidenceOfBrief({ ...b, pace: 12, big: 1 } as Brief)).toMatchObject({ pace: 12, big: 1 });
  });
});

describe("odds", () => {
  const p: Payoff = { day: "2026-12-19", waves: 17, bands: [
    { from: 0, to: 1, n: 17, median_users: 21, median_pace: 0.5, k1: 4 }, { from: 2, to: 4, n: 1, median_users: 60, median_pace: 1.1, k1: 0 },
    { from: 5, to: 14, n: 11, median_users: 8, median_pace: 0.2, k1: 0 }, { from: 15, to: null, n: 45, median_users: 5, median_pace: 0.2, k1: 2 }] };
  test("a launch is compared with past launches that were as late", () => {
    expect(lateBand(p, 8)).toMatchObject({ from: 5, n: 11 });
    expect(lateBand(p, 40)).toMatchObject({ from: 15, n: 45 });
    expect(lateBand(p, null)).toBeNull();
    expect(lateBand(null, 3)).toBeNull();
  });
  test("bands in words", () => {
    expect(p.bands.map(bandText)).toEqual(["0–1 days", "2–4 days", "5–14 days", "15+ days"]);
  });
});

describe("the order of the picks", () => {
  const term = (o: Partial<Term>): Term => ({ term: "x", status: "Heating", score: 50, age: 3, pace: 20, followerPace: 0, entrants: 2, leader: "", leaderUsers: 0, big: 0, verdict: "SKIP", reasons: "", theme: "Other", tags: [], ...o });
  test("a term the scan called comes before a higher score it did not call", () => {
    const picks = pickToday([{ day: "2026-12-19", terms: [term({ term: "loud", score: 90 }), term({ term: "watched", score: 40, verdict: "WATCH", status: "Dormant" }), term({ term: "go", score: 30, verdict: "GO" })] }]);
    expect(picks.map((t) => t.term)).toEqual(["go", "watched", "loud"]);
  });
  test("a term from an older scan is aged by the days since", () => {
    const picks = pickToday([{ day: "2026-12-19", terms: [] }, { day: "2026-12-17", terms: [term({ term: "old", age: 13 })] }]);
    expect(picks[0]).toMatchObject({ term: "old", age: 15, open: false });
  });
});
