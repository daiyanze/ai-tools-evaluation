/**
 * The one-time backfill: every extension in the store read once, so that names, launch dates and user
 * counts are known for all of them and not only for the ones that appeared since the first scan.
 *
 * scripts/backfill.ts reads the pages on your own machine into a folder; scripts/backfill-import.ts
 * copies the result into the data repository (backfill/items-<a..p>.csv) and into D1 (items, users).
 * This file holds the parts of both that need no network.
 */
import { csv, parseCsv } from "./csv";
import type { Item } from "./types";

/** One line of items.jsonl: an extension as its detail page showed it, and the day (Tokyo) it was read. */
export interface Read extends Item {
  read: string;
}

const ID = /^[a-p]{32}$/;

/** items.jsonl as a map; a later line for the same id replaces an earlier one, a cut last line is skipped. */
export function parseReads(text: string): Map<string, Read> {
  const out = new Map<string, Read>();
  for (const line of text.split("\n")) {
    if (!line) continue;
    try {
      const x = JSON.parse(line) as Read;
      if (x && typeof x.id === "string" && ID.test(x.id) && typeof x.read === "string") out.set(x.id, x);
    } catch {
      /* the run was stopped in the middle of this line: the id is read again */
    }
  }
  return out;
}

export const COLS = ["id", "name", "users", "rating", "ratings", "category", "created", "updated", "site", "publisher", "summary", "read"] as const;
const READ = COLS.indexOf("read");
const iso = (t: number | null | undefined) => (t ? new Date(t * 1000).toISOString().slice(0, 10) : "");
export const row = (x: Read): (string | number)[] =>
  [x.id, x.name, x.users ?? "", x.rating ?? "", x.nr ?? "", x.cat ?? "", iso(x.created), iso(x.updated), x.site ?? "", x.pub?.id ?? "", x.desc ?? "", x.read];

/**
 * The files for the data repository: one CSV per first letter of the id (16 files of a few MB each, where
 * one file of everything would pass GitHub's size limit). `old` is what the files held before: a row is
 * replaced only by a newer reading, so importing twice, or a second backfill, loses nothing.
 */
export function shardFiles(reads: Iterable<Read>, old: Record<string, string> = {}): Record<string, string> {
  const by = new Map<string, Map<string, (string | number)[]>>();
  const put = (r: (string | number)[]) => {
    const id = String(r[0]);
    if (!ID.test(id)) return;
    const m = by.get(id[0]) ?? by.set(id[0], new Map()).get(id[0])!;
    const was = m.get(id);
    if (!was || String(was[READ]) <= String(r[READ])) m.set(id, r);
  };
  for (const text of Object.values(old)) for (const r of parseCsv(text).slice(1)) if (r.length >= COLS.length) put(r);
  for (const x of reads) put(row(x));
  const out: Record<string, string> = {};
  for (const [letter, m] of [...by].sort()) out[`backfill/items-${letter}.csv`] = csv([[...COLS], ...[...m.values()].sort((a, b) => (a[0] < b[0] ? -1 : 1))]);
  return out;
}

export const ITEMS_SCHEMA = `
CREATE TABLE IF NOT EXISTS items (id TEXT PRIMARY KEY, name TEXT, users INTEGER, rating REAL, ratings INTEGER, category TEXT,
  created TEXT, updated TEXT, site TEXT, publisher TEXT, summary TEXT, read TEXT);
CREATE INDEX IF NOT EXISTS items_created ON items (created);
CREATE INDEX IF NOT EXISTS items_users ON items (users);
CREATE INDEX IF NOT EXISTS items_publisher ON items (publisher);
CREATE TABLE IF NOT EXISTS users (id TEXT, day TEXT, users INTEGER, PRIMARY KEY (id, day));
CREATE TABLE IF NOT EXISTS items_gone (id TEXT PRIMARY KEY, day TEXT);
CREATE INDEX IF NOT EXISTS items_gone_day ON items_gone (day);
CREATE INDEX IF NOT EXISTS users_day ON users (day);
`;

const lit = (v: unknown) =>
  v === null || v === undefined || v === "" ? "NULL" : typeof v === "number" ? String(v) : `'${String(v).replaceAll("'", "''")}'`;

/** SQL that puts rows (in COLS order) into items; an extension's row is replaced only by a reading at least as new. */
export function upsertSql(rows: unknown[][]): string[] {
  const out: string[] = [];
  for (let i = 0; i < rows.length; i += 50)
    out.push(`INSERT INTO items (${COLS.join(",")}) VALUES\n${rows.slice(i, i + 50).map((r) => `(${r.map(lit).join(",")})`).join(",\n")}\n` +
      `ON CONFLICT (id) DO UPDATE SET name=excluded.name, users=excluded.users, rating=excluded.rating, ratings=excluded.ratings, category=excluded.category,` +
      ` created=excluded.created, updated=excluded.updated, site=excluded.site, publisher=excluded.publisher, summary=excluded.summary, read=excluded.read WHERE excluded.read >= items.read;`);
  return out;
}

/**
 * SQL for D1, in pieces of `perFile` extensions (one file of 400,000 rows is too much for one upload).
 * items: one row per extension, replaced only by a newer reading. users: the count on the day it was
 * read, unless the daily scan already kept a count for that extension and day.
 */
export function itemsSql(reads: Iterable<Read>, perFile = 20_000): string[] {
  const files: string[] = [];
  let rows: Read[] = [];
  const flush = () => {
    if (!rows.length) return;
    const sql = [ITEMS_SCHEMA];
    for (let i = 0; i < rows.length; i += 50) {
      const part = rows.slice(i, i + 50);
      sql.push(...upsertSql(part.map(row)));
      const counted = part.filter((x) => typeof x.users === "number");
      if (counted.length) sql.push(`INSERT OR IGNORE INTO users (id, day, users) VALUES\n${counted.map((x) => `(${lit(x.id)},${lit(x.read)},${x.users})`).join(",\n")};`);
    }
    files.push(sql.join("\n"));
    rows = [];
  };
  for (const x of reads) {
    rows.push(x);
    if (rows.length >= perFile) flush();
  }
  flush();
  return files;
}
