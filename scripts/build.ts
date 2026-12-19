/**
 * Bun is the bundler: the Worker into dist/, the web app into public/, and the scan's page data
 * (DATA_DIR, default ./data: index/*.json and runs/<day>/*) into public/data/, with the alert feed, the
 * all-days CSV and the name list of the instant check written next to it. Wrangler uploads them as they are.
 */
import { cp, mkdir, readdir, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { feedAlerts } from "../src/alerts";
import { csv } from "../src/csv";
import { devIndex } from "../src/devs";
import { nameShards } from "../src/names";
import { record } from "../src/record";
import { weekly } from "../src/weekly";
import { parseSnapshot } from "../src/pipeline";
import type { CatalogItem, DayData, TermIndex } from "../src/types";

const data = process.env.DATA_DIR ?? "data";
await rm("dist", { recursive: true, force: true });
await rm("public", { recursive: true, force: true });
await mkdir("public/data", { recursive: true });

const worker = await Bun.build({ entrypoints: ["src/index.ts"], outdir: "dist", target: "browser", format: "esm", minify: true, sourcemap: "linked" });
const web = await Bun.build({ entrypoints: ["web/app.ts"], outdir: "public", target: "browser", format: "esm", minify: true });
for (const r of [worker, web]) if (!r.success) { for (const l of r.logs) console.error(l); process.exit(1); }
await cp("web/index.html", "public/index.html");
await cp("web/app.css", "public/app.css");
// Inter, the one typeface of the site, served from here so no page waits on another host
await cp("node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2", "public/inter.woff2");
for (const o of [...worker.outputs, ...web.outputs]) console.log(o.path.replace(process.cwd() + "/", ""), `${(o.size / 1024).toFixed(1)} KB`);

if (existsSync(join(data, "index"))) {
  await cp(join(data, "index"), "public/data/index", { recursive: true });
  if (existsSync(join(data, "runs"))) await cp(join(data, "runs"), "public/data/runs", { recursive: true });
  const days = existsSync(join(data, "runs")) ? await readdir(join(data, "runs")) : [];
  console.log(`data: ${days.length} day(s) from ${data}`);

  // alerts (the feed, /feed.xml), every term of every day as one CSV, and the name list of the instant check
  const read = async <T>(f: string, fallback: T) => (existsSync(join(data, f)) ? (JSON.parse(await Bun.file(join(data, f)).text()) as T) : fallback);
  const dayData = (await Promise.all(days.sort().map((d) => read<DayData | null>(`runs/${d}/day.json`, null)))).filter((d): d is DayData => !!d);
  await Bun.write("public/data/feed.json", JSON.stringify(feedAlerts(dayData)));
  const V: Record<string, string> = { G: "GO", W: "WATCH", S: "SKIP" };
  const rows = Object.entries(await read<TermIndex>("index/terms.json", {})).flatMap(([t, byDay]) =>
    Object.entries(byDay).sort().map(([d, [n, users, leader, big, v, score]]) => [t, d, n, users, leader, big, V[v] ?? v, score]));
  await Bun.write("public/data/export/terms.csv", csv([["term", "day", "entrants", "entrant_users", "leader_users", "n_10k_plus", "verdict", "score"], ...rows] as unknown as string[][]));
  const snapDay = existsSync(join(data, "snap/LATEST")) ? (await Bun.file(join(data, "snap/LATEST")).text()).trim() : "";
  const snap = snapDay && existsSync(join(data, `snap/${snapDay}.txt`)) ? parseSnapshot(await Bun.file(join(data, `snap/${snapDay}.txt`)).text()) : new Map<string, string>();
  const catalog = new Map(Object.entries(await read<Record<string, CatalogItem>>("catalog/items.json", {})));
  const termIndex = await read<TermIndex>("index/terms.json", {});
  await Bun.write("public/data/weekly.json", JSON.stringify(weekly(dayData, termIndex)));
  await Bun.write("public/data/record.json", JSON.stringify(record(termIndex, dayData[dayData.length - 1]?.day ?? "")));
  await Bun.write("public/data/devs.json", JSON.stringify(devIndex(catalog.values(), Date.now() / 1000)));
  const shards = nameShards(snap, catalog);
  for (const [k, text] of shards.entries()) await Bun.write(`public/data/names/${k}.txt`, text);
  await Bun.write("public/data/names/index.json", JSON.stringify({ day: snapDay, shards: snap.size ? shards.length : 0 }));
  console.log(`names: ${snap.size} from the snapshot of ${snapDay || "n/a"}; export: ${rows.length} term-days`);
} else {
  // no scan yet: the pages show "no runs yet"
  await mkdir("public/data/index", { recursive: true });
  await Bun.write("public/data/index/days.json", "{}");
  await Bun.write("public/data/index/terms.json", "{}");
  await Bun.write("public/data/feed.json", "[]");
  await Bun.write("public/data/weekly.json", "null");
  await Bun.write("public/data/record.json", "null");
  await Bun.write("public/data/devs.json", "[]");
  await Bun.write("public/data/names/index.json", JSON.stringify({ day: "", shards: 0 }));
  console.log(`data: none found in ${data}`);
}
