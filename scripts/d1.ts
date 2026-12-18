/**
 * Copy one day of scan results from DATA_DIR into the Cloudflare D1 database "nichedawn"
 * (the second copy, next to the data repository). Re-running a day replaces that day's rows.
 *
 *   bun run d1 [DATA_DIR] [--day YYYY-MM-DD] [--local]
 *
 * Remote needs CLOUDFLARE_API_TOKEN (with D1 Edit) and CLOUDFLARE_ACCOUNT_ID; the database is created on first use.
 * Tables: days, judged, report, new_items, entrants, gaps, and extra_items, which this script only creates:
 * another job may fill it and `bun run extra` reads it (see SCHEMA below and src/extra.ts).
 */
import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseCsv } from "../src/csv";
import { today } from "../src/pipeline";
import type { DayData } from "../src/types";

const DB = "nichedawn";

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS days (day TEXT PRIMARY KEY, new INTEGER, gone INTEGER, ids INTEGER, fresh INTEGER,
  checked INTEGER, go INTEGER, watch INTEGER, skip INTEGER, top TEXT, prev TEXT, sweep_errors INTEGER, check_errors INTEGER, cats TEXT);
CREATE TABLE IF NOT EXISTS judged (day TEXT, term TEXT, verdict TEXT, score REAL, reasons TEXT, wave_days REAL, newest_days REAL,
  entrants INTEGER, leader TEXT, leader_pace REAL, best_follower_pace REAL, max_users_relevant INTEGER, n_10k_plus INTEGER,
  PRIMARY KEY (day, term));
CREATE TABLE IF NOT EXISTS report (day TEXT, term TEXT, relevant_on_page1 INTEGER, max_users_relevant INTEGER, n_10k_plus INTEGER,
  new_120d INTEGER, new_users_total INTEGER, new_max_users INTEGER, newest_age_days INTEGER, top_new_examples TEXT,
  PRIMARY KEY (day, term));
CREATE TABLE IF NOT EXISTS new_items (day TEXT, id TEXT, name TEXT, users INTEGER, rating REAL, ratings INTEGER,
  category TEXT, created TEXT, site TEXT, PRIMARY KEY (day, id));
CREATE TABLE IF NOT EXISTS entrants (day TEXT, term TEXT, rank INTEGER, name TEXT, users INTEGER, age_days INTEGER,
  PRIMARY KEY (day, term, rank));
CREATE TABLE IF NOT EXISTS gaps (day TEXT, kind TEXT, term TEXT, id TEXT, name TEXT, users INTEGER, days INTEGER,
  PRIMARY KEY (day, kind, term, id));
CREATE TABLE IF NOT EXISTS extra_items (day TEXT, term TEXT, source TEXT, items TEXT, PRIMARY KEY (day, term, source));
CREATE INDEX IF NOT EXISTS judged_term ON judged (term, day);
CREATE INDEX IF NOT EXISTS new_items_id ON new_items (id);
`;

const lit = (v: unknown) =>
  v === null || v === undefined || v === "" ? "NULL" : typeof v === "number" ? String(v) : `'${String(v).replaceAll("'", "''")}'`;
const num = (v: string) => (v === "" || isNaN(Number(v)) ? v : Number(v));

function inserts(table: string, cols: string[], rows: unknown[][]) {
  const out: string[] = [];
  for (let i = 0; i < rows.length; i += 50)
    out.push(`INSERT INTO ${table} (${cols.join(",")}) VALUES\n` + rows.slice(i, i + 50).map((r) => `(${r.map(lit).join(",")})`).join(",\n") + ";");
  return out;
}

/** SQL that replaces one day's rows. */
export async function daySql(dataDir: string, day: string) {
  const R = join(dataDir, "runs", day);
  const d = JSON.parse(await Bun.file(join(R, "day.json")).text()) as DayData;
  const csvRows = async (f: string) => {
    const file = Bun.file(join(R, f));
    if (!(await file.exists())) return [];
    const [, ...rows] = parseCsv(await file.text());
    return rows.filter((r) => r.length > 1);
  };
  const m = d.meta;
  const sql = [SCHEMA];
  for (const t of ["days", "judged", "report", "new_items", "entrants", "gaps"]) sql.push(`DELETE FROM ${t} WHERE day = ${lit(day)};`);
  sql.push(...inserts("days", ["day", "new", "gone", "ids", "fresh", "checked", "go", "watch", "skip", "top", "prev", "sweep_errors", "check_errors", "cats"],
    [[day, m.new, m.gone, m.ids, m.fresh, m.checked, m.go, m.watch, m.skip, m.top, m.prev, m.sweepErrors, m.checkErrors, JSON.stringify(d.cats)]]));
  // judged.csv: verdict,score,term,... -> term first in the table
  sql.push(...inserts("judged", ["day", "verdict", "score", "term", "reasons", "wave_days", "newest_days", "entrants", "leader", "leader_pace",
    "best_follower_pace", "max_users_relevant", "n_10k_plus"], (await csvRows("judged.csv")).map((r) => [day, ...r.map(num)])));
  sql.push(...inserts("report", ["day", "term", "relevant_on_page1", "max_users_relevant", "n_10k_plus", "new_120d", "new_users_total",
    "new_max_users", "newest_age_days", "top_new_examples"], (await csvRows("report.csv")).map((r) => [day, r[0], ...r.slice(1, 8).map(num), r[8]])));
  sql.push(...inserts("new_items", ["day", "id", "name", "users", "rating", "ratings", "category", "created", "site"],
    (await csvRows("new.csv")).map((r) => [day, r[0], r[1], num(r[2]), num(r[3]), num(r[4]), r[5], r[6], r[7]])));
  sql.push(...inserts("entrants", ["day", "term", "rank", "name", "users", "age_days"],
    Object.entries(d.entrants).flatMap(([t, es]) => es.map((e, i) => [day, t, i + 1, e.name, e.users, e.age]))));
  sql.push(...inserts("gaps", ["day", "kind", "term", "id", "name", "users", "days"],
    (d.gaps ?? []).map((g) => [day, g.kind, g.term || "-", g.id, g.name, g.users, g.days])));
  return sql.join("\n");
}

export async function sh(cmd: string[]) {
  const p = Bun.spawn(cmd, { stdout: "pipe", stderr: "inherit" });
  const out = await new Response(p.stdout).text();
  if ((await p.exited) !== 0) throw new Error(`${cmd.join(" ")} failed:\n${out}`);
  return out;
}

async function databaseId() {
  const find = async () => (JSON.parse(await sh(["bunx", "wrangler", "d1", "list", "--json"])) as { name: string; uuid: string }[]).find((x) => x.name === DB)?.uuid;
  let id = await find();
  if (!id) {
    console.log(`creating D1 database ${DB}`);
    await sh(["bunx", "wrangler", "d1", "create", DB]);
    id = await find();
  }
  if (!id) throw new Error(`D1 database ${DB} not found`);
  return id;
}

/** `wrangler d1 execute` on the database, local or remote; give a SQL file or one command. */
export async function d1(local: boolean, what: { file: string } | { command: string }) {
  await mkdir(".wrangler", { recursive: true });
  const id = local ? "00000000-0000-0000-0000-000000000000" : await databaseId();
  const cfg = resolve(".wrangler/d1.jsonc");
  await Bun.write(cfg, JSON.stringify({ name: "nichedawn-d1", compatibility_date: "2026-12-01", d1_databases: [{ binding: "DB", database_name: DB, database_id: id }] }));
  const base = ["bunx", "wrangler", "d1", "execute", DB, "-c", cfg, local ? "--local" : "--remote"];
  return "file" in what ? sh([...base, "--file", what.file, "-y"]) : sh([...base, "--json", "--command", what.command]);
}

export const cli = () => {
  const args: string[] = process.argv.slice(2);
  const di = args.indexOf("--day");
  return { day: di >= 0 ? args[di + 1] : today(), local: args.includes("--local"),
    data: args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--day") ?? "data" };
};

if (import.meta.main) {
  const { day, local, data } = cli();
  await mkdir(".wrangler", { recursive: true });
  const file = resolve(`.wrangler/d1-${day}.sql`);
  await Bun.write(file, await daySql(data, day));
  await d1(local, { file });
  const check = await d1(local, { command:
    `SELECT (SELECT count(*) FROM judged WHERE day='${day}') AS judged, (SELECT count(*) FROM new_items WHERE day='${day}') AS new_items, (SELECT count(*) FROM days) AS days` });
  console.log(`D1 ${local ? "(local)" : ""} ${day}:`, JSON.stringify(JSON.parse(check)[0]?.results?.[0] ?? check));
}
