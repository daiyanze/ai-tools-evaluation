/**
 * The daily scan, as one command. Results go into DATA_DIR (the data repository's checkout in GitHub Actions).
 *
 *   bun run scan [DATA_DIR] [--day YYYY-MM-DD]      (DATA_DIR defaults to ./data)
 *
 * DATA_DIR keeps: snap/ (the last 2 id snapshots, to find what is new), runs/<day>/ (report.csv,
 * judged.csv, new.csv, summary.md, new.txt, day.json; 30 days), index/ (days.json, terms.json; 90 days).
 */
import { runScan, type Runner } from "../src/flow";
import { firstError, pool, runJob, today, type Ctx } from "../src/pipeline";
import { SCAN } from "../src/config";
import { DirStore } from "../src/store";

const HEADERS = { "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131 Safari/537.36", "Accept-Language": "en-US" };
async function fetchText(url: string) {
  const r = await fetch(url, { headers: HEADERS });
  if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
  return r.text();
}

const args: string[] = process.argv.slice(2);
const di = args.indexOf("--day");
const day = di >= 0 ? args[di + 1] : today();
const data = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--day") ?? "data";
const c: Ctx = { store: new DirStore(data), fetchText, base: process.env.CWS_BASE ?? SCAN.storeBase, day, run: `scan-${day}` };

const runner: Runner = {
  async step(name, fn) {
    const t = performance.now();
    const r = await fn();
    const s = JSON.stringify(r);
    console.log(`${name.padEnd(18)} ${((performance.now() - t) / 1000).toFixed(1).padStart(6)}s  ${s.length < 160 ? s : s.slice(0, 157) + "..."}`);
    return r;
  },
  async dispatch(name, jobs) {
    const t = performance.now();
    // each batch opens SCAN.connections connections: 3 batches at once = 18 requests in flight.
    // More gets the runner's IP blocked by the store (2026-12-17: 36 in flight, every check search came back empty).
    const res = await pool(jobs.map((j) => () => runJob(c, j)), 3);
    const errors = res.reduce((s, r) => s + (r?.errors ?? 1), 0);
    console.log(`${name.padEnd(18)} ${((performance.now() - t) / 1000).toFixed(1).padStart(6)}s  ${jobs.length} batches, ${errors} errors${errors && firstError.msg ? ` (first: ${firstError.msg})` : ""}`);
  },
};

const out = await runScan(runner, c);
console.log("done", out);
const summary = process.env.GITHUB_STEP_SUMMARY;
if (summary) {
  const md = (await c.store.getText(`runs/${day}/summary.md`)) ?? "";
  await Bun.write(summary, md + `\n\n${out.ids} ids, ${out.new} new, ${out.gone} delisted, ${out.seconds}s.\n`);
}
