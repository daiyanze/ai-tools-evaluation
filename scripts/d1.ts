/**
 * Copy one day of scan results from DATA_DIR into the Cloudflare D1 database "cws-new-terms"
 * (the second copy, next to the data repository). Re-running a day replaces that day's rows.
 *
 *   bun run d1 [DATA_DIR] [--day YYYY-MM-DD] [--local]
 *
 * Remote needs CLOUDFLARE_API_TOKEN (with D1 Edit) and CLOUDFLARE_ACCOUNT_ID; the database is created on first use.
 * Tables: days, judged, report, new_items, entrants (see SCHEMA below).
 */
import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { today } from "../src/pipeline";
import type { DayData } from "../src/types";

const DB = "cws-new-terms";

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
CREATE INDEX IF NOT EXISTS judged_term ON judged (term, day);
CREATE INDEX IF NOT EXISTS new_items_id ON new_items (id);
`;

/** RFC 4180 CSV -> rows of strings. */
export function parseCsv(t: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) {
      if (ch === '"') {
        if (t[i + 1] === '"') { cell += '"'; i++; } else q = false;
      } else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && t[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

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
  for (const t of ["days", "judged", "report", "new_items", "entrants"]) sql.push(`DELETE FROM ${t} WHERE day = ${lit(day)};`);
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
  return sql.join("\n");
}

async function sh(cmd: string[]) {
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

if (import.meta.main) {
  const args: string[] = process.argv.slice(2);
  const di = args.indexOf("--day");
  const day = di >= 0 ? args[di + 1] : today();
  const local = args.includes("--local");
  const data = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--day") ?? "data";
  await mkdir(".wrangler", { recursive: true });
  const file = resolve(`.wrangler/d1-${day}.sql`);
  await Bun.write(file, await daySql(data, day));
  const id = local ? "00000000-0000-0000-0000-000000000000" : await databaseId();
  const cfg = resolve(".wrangler/d1.jsonc");
  await Bun.write(cfg, JSON.stringify({ name: "cws-new-terms-d1", compatibility_date: "2026-12-01", d1_databases: [{ binding: "DB", database_name: DB, database_id: id }] }));
  await sh(["bunx", "wrangler", "d1", "execute", DB, "-c", cfg, local ? "--local" : "--remote", "--file", file, "-y"]);
  const check = await sh(["bunx", "wrangler", "d1", "execute", DB, "-c", cfg, local ? "--local" : "--remote", "--json", "--command",
    `SELECT (SELECT count(*) FROM judged WHERE day='${day}') AS judged, (SELECT count(*) FROM new_items WHERE day='${day}') AS new_items, (SELECT count(*) FROM days) AS days`]);
  console.log(`D1 ${local ? "(local)" : ""} ${day}:`, JSON.stringify(JSON.parse(check)[0]?.results?.[0] ?? check));
}
