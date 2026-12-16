// The cases the rules were drawn from (ported from test_judge.py), plus the noise rule.
import { describe, expect, test } from "bun:test";
import { judge } from "../src/judge";
import type { Stat } from "../src/types";

function term(q: string, ents: [string, number, number][], big = 0, site?: (i: number) => string): Stat {
  const rows = ents.map(([name, users, age], i) => ({ name, users, age, rel: true, reln: true, site: site ? site(i) : `site-${name}` }));
  return { q, rows, big_rel: big, max_rel: Math.max(0, ...ents.map((e) => e[1])), n: rows.length, n_rel: rows.length,
    max_all: 0, n_new: 0, new_users: 0, new_max: 0, min_age: null };
}

describe("judge", () => {
  test("WhatsApp day two is GO", () => {
    const r = judge(term("whatsapp audio sticker", [["A", 800, 2], ["B", 150, 2], ["C", 20, 1]]));
    expect(r.verdict).toBe("GO");
  });
  test("WhatsApp day eighteen is late", () => {
    const r = judge(term("whatsapp audio sticker", [["A", 6000, 17], ["B", 610, 18], ["C", 112, 13]]));
    expect(r.verdict).toBe("SKIP");
    expect(r.reasons).toContain("late");
  });
  test("MakerWorld followers stuck", () => {
    expect(judge(term("makerworld to kobra", [["Leader", 600, 9], ["F1", 61, 11], ["F2", 39, 11], ["F3", 2, 3]])).verdict).toBe("SKIP");
  });
  test("needs a device: never GO", () => {
    expect(judge(term("makerworld to qidi", [["A", 500, 1]])).verdict).not.toBe("GO");
  });
  test("spam", () => {
    const r = judge(term("bank statement converter", Array.from({ length: 12 }, (_, i) => [`S${i}`, i % 5, 10] as [string, number, number])));
    expect(r.verdict).toBe("SKIP");
    expect(r.reasons).toContain("spam");
  });
  test("taken", () => {
    expect(judge(term("hide ai overviews", [["A", 300, 3]], 2)).verdict).toBe("SKIP");
  });
  test("off-limits", () => {
    expect(judge(term("youtube downloader", [["A", 900, 1]])).verdict).toBe("SKIP");
  });
  test("fresh but tiny is WATCH", () => {
    expect(judge(term("chatgpt dots", [["A", 14, 5]])).verdict).toBe("WATCH");
  });
  test("one publisher with 0 users is noise", () => {
    const r = judge(term("brief", [["Brief for Gmail", 0, 0]]));
    expect(r.verdict).toBe("SKIP");
    expect(r.reasons).toContain("noise");
  });
  test("two publishers with 0 users stay WATCH", () => {
    expect(judge(term("ornaments", [["A", 0, 1], ["B", 0, 1]])).verdict).toBe("WATCH");
  });
});
