/**
 * The store's movements as three boards, for /store: extensions that joined the store's list, ones
 * that left it, and ones gaining users. The Worker answers /api/board from the D1 tables the daily
 * scan fills (new_items, items_gone, items, users); nothing here is a pre-built file.
 *
 * Rising compares each extension's two latest readings. The scan reads an extension launched in the
 * last 90 days about weekly and any other about monthly, so the two readings are days or weeks apart
 * and the board gives the gain a day next to the gain, to compare extensions read at different gaps.
 */
import { ItemError, type Db } from "./items";

export const BOARD = {
  rows: 100,
  /** New and Gone: the windows a board can cover, in scan days */
  windows: [1, 7, 30],
  /** Rising: the latest reading is at most this many days old, and the one before it at most `risingGap` days older */
  risingDays: 8,
  risingGap: 35,
  /** Rising by rate: only extensions that had this many users at the earlier reading (a jump from 3 to 30 says little) */
  rateFloor: 100,
};

export type BoardKind = "new" | "gone" | "rising";
export type RisingSort = "gain" | "rate";

/** `read`: the day the user count was read off the store page */
export interface NewRow { day: string; id: string; name: string; users: number | null; category: string | null; created: string | null; read: string }
export interface GoneRow { day: string; id: string; name: string; users: number | null; category: string | null; created: string | null; updated: string | null; read: string }
export interface RisingRow {
  id: string; name: string; created: string | null;
  users: number; day: string;
  before: number; before_day: string;
  gain: number;
  /** users gained a day between the two readings */
  pace: number;
}

export interface Board<R> {
  kind: BoardKind;
  /** the latest scan day in the database; the windows count back from it */
  latest: string | null;
  from: string | null;
  /** how many there were in the window; `rows` holds the biggest BOARD.rows of them */
  total: number;
  rows: R[];
}

const all = async <T>(db: Db, sql: string, ...v: unknown[]) => (await db.prepare(sql).bind(...v).all<T>()).results;
/** `day` moved by `n` days. */
export const shift = (day: string, n: number) => new Date(Date.parse(day + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const latestDay = async (db: Db) => (await all<{ day: string | null }>(db, "SELECT MAX(day) AS day FROM days"))[0]?.day ?? null;

/** Extensions that joined the store's list in the last `days` scan days, the ones with most users first. */
export async function newBoard(db: Db, days: number): Promise<Board<NewRow>> {
  const latest = await latestDay(db);
  if (!latest) return { kind: "new", latest, from: null, total: 0, rows: [] };
  const from = shift(latest, 1 - days);
  const [n] = await all<{ n: number }>(db, "SELECT COUNT(*) AS n FROM new_items WHERE day >= ?1", from);
  // the count on the listing page when it joined, or a later one if the scan has read it again
  const rows = await all<NewRow>(db, `SELECT n.day, n.id, COALESCE(i.name, n.name) AS name, COALESCE(i.users, n.users) AS users, n.category, n.created,
      CASE WHEN i.users IS NOT NULL THEN i.read ELSE n.day END AS read
    FROM new_items n LEFT JOIN items i ON i.id = n.id WHERE n.day >= ?1 ORDER BY users DESC, n.day DESC, n.id LIMIT ${BOARD.rows}`, from);
  return { kind: "new", latest, from, total: n?.n ?? 0, rows };
}

/** Extensions missing from the store's list since a day in the window, biggest first. Only ones the scan had read have a name to show. */
export async function goneBoard(db: Db, days: number): Promise<Board<GoneRow>> {
  const latest = await latestDay(db);
  if (!latest) return { kind: "gone", latest, from: null, total: 0, rows: [] };
  const from = shift(latest, 1 - days);
  const [n] = await all<{ n: number }>(db, "SELECT COUNT(*) AS n FROM items_gone WHERE day >= ?1", from);
  // read <= day: an extension the scan has read since is listed again
  const rows = await all<GoneRow>(db, `SELECT g.day, g.id, i.name, i.users, i.category, i.created, i.updated, i.read
    FROM items_gone g JOIN items i ON i.id = g.id WHERE g.day >= ?1 AND i.read <= g.day ORDER BY i.users DESC, g.day DESC, g.id LIMIT ${BOARD.rows}`, from);
  return { kind: "gone", latest, from, total: n?.n ?? 0, rows };
}

/** Extensions whose latest reading is above the one before it: by users gained, or by how many times over (from BOARD.rateFloor users up). */
export async function risingBoard(db: Db, sort: RisingSort): Promise<Board<RisingRow>> {
  const latest = await latestDay(db);
  if (!latest) return { kind: "rising", latest, from: null, total: 0, rows: [] };
  const from = shift(latest, 1 - BOARD.risingDays);
  const pairs = `FROM users a JOIN users b ON b.id = a.id AND b.day = (SELECT MAX(day) FROM users WHERE id = a.id AND day < a.day)
    WHERE a.day >= ?1 AND a.day = (SELECT MAX(day) FROM users WHERE id = a.id) AND a.users > b.users
      AND julianday(a.day) - julianday(b.day) <= ${BOARD.risingGap}${sort === "rate" ? ` AND b.users >= ${BOARD.rateFloor}` : ""}`;
  const [n] = await all<{ n: number }>(db, `SELECT COUNT(*) AS n ${pairs}`, from);
  const rows = await all<RisingRow>(db, `SELECT a.id, COALESCE(i.name, a.id) AS name, i.created, a.users, a.day, b.users AS before, b.day AS before_day, a.users - b.users AS gain,
      ROUND((a.users - b.users) / (julianday(a.day) - julianday(b.day)), 1) AS pace
    ${pairs.replace("FROM users a", "FROM users a LEFT JOIN items i ON i.id = a.id")}
    ORDER BY ${sort === "rate" ? "a.users * 1.0 / b.users" : "gain"} DESC, a.id LIMIT ${BOARD.rows}`, from);
  return { kind: "rising", latest, from, total: n?.n ?? 0, rows };
}

/** The board a request asks for. */
export function board(db: Db, kind: string, days: string, sort: string): Promise<Board<NewRow | GoneRow | RisingRow>> {
  const d = Number(days || BOARD.windows[1]);
  if (kind === "rising") return risingBoard(db, sort === "rate" ? "rate" : "gain");
  if (!BOARD.windows.includes(d)) throw new ItemError(`The window is ${BOARD.windows.join(", ")} days.`);
  if (kind === "new") return newBoard(db, d);
  if (kind === "gone") return goneBoard(db, d);
  throw new ItemError("The board is new, gone or rising.");
}
