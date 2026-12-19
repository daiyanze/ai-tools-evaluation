/**
 * Which extensions the scan reads again today, so that the whole store's names and user counts stay
 * current after the one-time backfill. No ledger is kept: an extension's turn comes from its id, so the
 * same day always gives the same list and every id is read once per cycle.
 */
import { REFRESH } from "./config";

/** A stable number from an id, 0 <= slot < n. */
export function slot(id: string, n: number): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return (h >>> 0) % n;
}

export const dayNumber = (day: string) => Math.floor(Date.parse(day + "T00:00:00Z") / 864e5);

/**
 * The ids due on `day`: one in cycleDays of the store, and one in recentCycleDays of `recent` (the
 * extensions launched lately, which is where new terms come from). `skip` is what today's scan reads anyway.
 */
export function due(ids: Iterable<string>, day: string, recent: Set<string>, skip: Set<string>, r = REFRESH): string[] {
  const n = dayNumber(day), out: string[] = [];
  for (const id of ids) {
    if (skip.has(id)) continue;
    const cycle = recent.has(id) ? r.recentCycleDays : r.cycleDays;
    if (slot(id, cycle) === n % cycle) out.push(id);
  }
  return out.slice(0, r.max);
}
