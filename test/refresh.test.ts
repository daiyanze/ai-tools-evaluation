// The rolling re-read's schedule; no network.
import { describe, expect, test } from "bun:test";
import { due, slot } from "../src/refresh";

const ids = Array.from({ length: 3000 }, (_, i) => [...i.toString(16).padStart(32, "0")].map((c) => "abcdefghijklmnop"[parseInt(c, 16)]).join(""));
const day = (n: number) => new Date(Date.UTC(2026, 11, 20) + n * 864e5).toISOString().slice(0, 10);

describe("refresh", () => {
  test("every id comes up exactly once in a cycle, recent ones once a week", () => {
    const recent = new Set(ids.slice(0, 300));
    const count = new Map<string, number>();
    for (let n = 0; n < 210; n++) for (const i of due(ids, day(n), recent, new Set())) count.set(i, (count.get(i) ?? 0) + 1);
    for (const i of ids) expect(count.get(i)).toBe(recent.has(i) ? 30 : 7);
  });
  test("a day's share is about a thirtieth, skips what the scan reads anyway, and is capped", () => {
    const d = due(ids, day(3), new Set(), new Set());
    expect(d.length).toBeGreaterThan(60);
    expect(d.length).toBeLessThan(140);
    expect(due(ids, day(3), new Set(), new Set(d.slice(0, 10))).length).toBe(d.length - 10);
    expect(due(ids, day(3), new Set(), new Set(), { cycleDays: 30, recentCycleDays: 7, recentDays: 90, max: 5, maxMinutes: 1, tries: 1 }).length).toBe(5);
    expect(slot(ids[1], 30)).toBe(slot(ids[1], 30));
  });
});
