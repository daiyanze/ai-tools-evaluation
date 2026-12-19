// The store's three boards: the same SQL the Worker runs on D1, here on an in-memory SQLite.
import { Database } from "bun:sqlite";
import { expect, test } from "bun:test";
import { ITEMS_SCHEMA, upsertSql } from "../src/backfill";
import { board, goneBoard, newBoard, risingBoard, shift, type GoneRow, type RisingRow } from "../src/boards";
import { ItemError, type Db } from "../src/items";
import { SCHEMA } from "../scripts/d1";
import { zh } from "../web/zh";

const id = (c: string) => c.repeat(32);

function seeded(): Db {
  const d = new Database(":memory:");
  d.exec(SCHEMA);
  d.exec(ITEMS_SCHEMA);
  for (const day of ["2026-12-01", "2026-12-12", "2026-12-18", "2026-12-19"]) d.exec(`INSERT INTO days (day) VALUES ('${day}')`);
  for (const sql of upsertSql([
    [id("a"), "Big Old One", 50000, 4.5, 900, "productivity/tools", "2021-01-01", "2026-11-01", "", "", "", "2026-12-12"],
    [id("b"), "Fresh Riser", 900, "", "", "productivity/tools", "2026-12-10", "", "", "", "", "2026-12-19"],
    [id("c"), "Left And Back", 7000, "", "", "", "2024-01-01", "", "", "", "", "2026-12-19"],
    [id("d"), "Really Gone", 12000, "", "", "lifestyle/fun", "2023-05-05", "2026-01-01", "", "", "", "2026-12-10"],
    [id("e"), "Small Gone", 40, "", "", "", "2026-11-11", "", "", "", "", "2026-12-17"],
  ])) d.exec(sql);
  d.exec(`INSERT INTO new_items (day, id, name, users, category, created) VALUES
    ('2026-12-19','${id("b")}','Fresh Riser',3,'productivity/tools','2026-12-10'),
    ('2026-12-19','${id("f")}','Just Listed',NULL,'productivity/tools','2026-12-18'),
    ('2026-12-18','${id("g")}','Yesterday',20,'lifestyle/fun','2025-02-02'),
    ('2026-12-01','${id("h")}','Weeks Ago',5000,'lifestyle/fun','2026-11-30');
  INSERT INTO items_gone (id, day) VALUES ('${id("c")}','2026-12-15'),('${id("d")}','2026-12-18'),('${id("e")}','2026-12-19'),('${id("p")}','2026-12-19');
  INSERT INTO users (id, day, users) VALUES
    ('${id("a")}','2026-11-12',49000),('${id("a")}','2026-12-12',50000),
    ('${id("b")}','2026-12-12',300),('${id("b")}','2026-12-19',900),
    ('${id("c")}','2026-10-01',2000),('${id("c")}','2026-12-19',7000),
    ('${id("d")}','2026-12-10',12000),
    ('${id("e")}','2026-12-12',50),('${id("e")}','2026-12-17',40);`);
  return { prepare: (sql) => ({ bind: (...v) => ({ all: async <T>() => ({ results: d.query(sql).all(...(v as string[])) as T[] }) }) }) };
}

test("a day moved by a number of days", () => {
  expect(shift("2026-12-19", -6)).toBe("2026-12-13");
  expect(shift("2026-12-31", 1)).toBe("2027-01-01");
});

test("new: the window counts back from the latest scan; the newest known count sorts them, no count last", async () => {
  const day = await newBoard(seeded(), 1);
  expect(day.from).toBe("2026-12-19");
  expect(day.rows.map((r) => [r.name, r.users])).toEqual([["Fresh Riser", 900], ["Just Listed", null]]);
  // every count comes with the day it was read
  for (const r of day.rows) expect(r.read).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  const week = await newBoard(seeded(), 7);
  expect(week.total).toBe(3);
  expect(week.rows.map((r) => r.name)).toEqual(["Fresh Riser", "Yesterday", "Just Listed"]);
  expect((await newBoard(seeded(), 30)).rows[0].name).toBe("Weeks Ago");
});

test("gone: biggest first; one read again since is listed again; one never read is counted but has no row", async () => {
  const b = await goneBoard(seeded(), 7);
  expect(b.total).toBe(4);
  expect(b.rows.map((r) => r.name)).toEqual(["Really Gone", "Small Gone"]);
  expect((b.rows[0] as GoneRow).day).toBe("2026-12-18");
  expect((b.rows[0] as GoneRow).read <= (b.rows[0] as GoneRow).day).toBe(true);
});

test("rising: the two latest readings, when the latest is recent, higher, and the gap is short", async () => {
  const b = await risingBoard(seeded(), "gain");
  // a: latest reading 12-12 is in the 8 days; b: +600 in 7 days; c: readings 79 days apart; e: fell
  expect(b.rows.map((r) => [r.name, r.gain, r.pace])).toEqual([["Big Old One", 1000, 33.3], ["Fresh Riser", 600, 85.7]]);
  const rate = await risingBoard(seeded(), "rate");
  expect(rate.rows.map((r: RisingRow) => r.name)).toEqual(["Fresh Riser", "Big Old One"]);
});

test("what a request may ask for", async () => {
  expect((await board(seeded(), "new", "", "")).from).toBe("2026-12-13");
  expect((await board(seeded(), "rising", "", "rate")).kind).toBe("rising");
  expect(() => board(seeded(), "new", "5", "")).toThrow(ItemError);
  expect(() => board(seeded(), "top", "7", "")).toThrow(ItemError);
});

test("the page has Chinese wording", () => {
  expect(zh("Store activity")).toBe("全店动态");
  expect(zh("top 100 of 1,202")).toBe("前 100 个，共 1,202 个");
});

test("running a day again keeps the readings other jobs wrote for that day", async () => {
  const { usersSql } = await import("../scripts/d1");
  const d = new Database(":memory:");
  d.exec(SCHEMA);
  d.exec(`INSERT INTO users (id, day, users) VALUES ('${id("a")}','2026-12-19',77)`); // the backfill read it that day
  for (let run = 0; run < 2; run++) d.exec(usersSql("2026-12-19", new Map([[id("b"), 5]])).join("\n"));
  expect(d.query("SELECT id, users FROM users ORDER BY id").all()).toEqual([{ id: id("a"), users: 77 }, { id: id("b"), users: 5 }]);
});

test("a database the scan has not given the store-wide tables yet: the query fails, the tables are made, it answers", async () => {
  const { ensureTables, missingTable } = await import("../src/items");
  const d = new Database(":memory:");
  d.exec(SCHEMA); // what the daily import made before the store-wide tables existed
  d.exec("DROP TABLE users");
  d.exec("INSERT INTO days (day) VALUES ('2026-12-19')");
  d.exec(`INSERT INTO new_items (day, id, name, users) VALUES ('2026-12-19','${id("a")}','Only In New',7)`);
  const db: Db = { prepare: (sql) => ({ bind: (...v) => ({ all: async <T>() => ({ results: d.query(sql).all(...(v as string[])) as T[] }) }) }) };
  const err = await newBoard(db, 7).catch((e) => e);
  expect(missingTable(err)).toBe(true);
  await ensureTables(db);
  expect((await newBoard(db, 7)).rows.map((r) => r.name)).toEqual(["Only In New"]);
  expect((await goneBoard(db, 7)).rows).toEqual([]);
  expect((await risingBoard(db, "gain")).rows).toEqual([]);
});
