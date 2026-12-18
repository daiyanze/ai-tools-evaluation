/**
 * The instant check: judge any term now, with the rules of the daily scan (judge.ts).
 *
 * The extensions of a term are the ones with every word of it in their name, found in the name list
 * the build wrote (names.ts). Numbers come from the catalog when the scan read the extension on the
 * list's day, and from the extension's store page otherwise (at most SCAN.matchCap pages per check,
 * read as USER_AGENT). Nothing here needs the Worker runtime, so it is tested with plain functions.
 */
import { CHECK, SCAN } from "./config";
import { makeBrief, type Brief } from "./brief";
import { stat, toks } from "./check";
import { staleLeader } from "./gaps";
import { judge } from "./judge";
import type { NameRow } from "./names";
import type { Gap, Item, Verdict } from "./types";

export interface CheckDeps {
  /** the name list and the day it was written */
  names(): Promise<{ day: string; rows: NameRow[] }>;
  /** read one extension's store page; null when it cannot be read. Leave out to use catalog numbers only. */
  detail?: (id: string) => Promise<Item | null>;
  now: number;
}

export interface CheckResult {
  term: string;
  /** day of the name list */
  day: string;
  verdict: Verdict;
  /** extensions with the term in their name, in the whole store */
  matched: number;
  /** how many of them the verdict counts (at most SCAN.matchCap) */
  counted: number;
  /** pages read just now, and how many of those failed */
  read: number;
  failed: number;
  /** true when not every matching extension could be counted: treat the verdict as a first look */
  partial: boolean;
  gap: Gap | null;
  brief: Brief;
  rows: { id: string; name: string; users: number; age: number | null; updated_days: number | null }[];
}

export class CheckError extends Error {}

/** The term as the check uses it: lower-case words. Throws CheckError when it cannot be checked. */
export function cleanTerm(raw: string): string {
  const words = toks(raw);
  const term = words.join(" ");
  if (term.length < 2) throw new CheckError("Type at least two letters or digits.");
  if (words.length > CHECK.maxWords || term.length > CHECK.maxChars) throw new CheckError(`Use at most ${CHECK.maxWords} words and ${CHECK.maxChars} characters.`);
  return term;
}

async function pool<T, R>(xs: T[], limit: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(xs.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, xs.length) }, async () => {
    while (next < xs.length) {
      const i = next++;
      out[i] = await fn(xs[i]);
    }
  }));
  return out;
}

export async function checkTerm(raw: string, deps: CheckDeps): Promise<CheckResult> {
  const term = cleanTerm(raw);
  const qt = term.split(" ");
  const { day, rows } = await deps.names();
  const hits = rows.filter((r) => qt.every((t) => r.words.includes(t)));
  // newest known first, then the ones nobody has read yet
  const born = (r: NameRow) => r.item?.created ?? 0;
  const picked = [...hits].sort((a, b) => born(b) - born(a)).slice(0, SCAN.matchCap);

  const items: Record<string, Item> = {};
  const todo: NameRow[] = [];
  for (const r of picked) {
    if (r.item && (r.item.read === day || !deps.detail)) items[r.id] = r.item;
    else if (deps.detail) todo.push(r);
  }
  let failed = 0;
  await pool(todo, CHECK.connections, async (r) => {
    const x = await deps.detail!(r.id).catch(() => null);
    if (x) items[r.id] = x;
    else if (r.item) items[r.id] = r.item; // an older reading is better than none
    else failed++;
  });

  const s = stat(term, Object.values(items), deps.now);
  const counted = Object.keys(items).length;
  const verdict = judge(s);
  return {
    term, day, verdict, brief: makeBrief(s, items, verdict, deps.now), matched: hits.length, counted, read: todo.length, failed,
    partial: counted < hits.length,
    gap: staleLeader(s, items, deps.now),
    rows: s.rows.filter((r) => r.rel).sort((a, b) => b.users - a.users).slice(0, CHECK.rows).map((r) => {
      const u = items[r.id!]?.updated;
      return { id: r.id!, name: r.name, users: r.users, age: r.age, updated_days: u ? Math.trunc((deps.now - u) / 86400) : null };
    }),
  };
}
