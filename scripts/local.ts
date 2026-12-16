/**
 * Run the whole scan on this machine with Bun: same code and order as on Cloudflare, a folder instead of R2,
 * batches run in-process (QUEUE_CONCURRENCY at a time, like the queue consumers).
 *
 *   bun run local [DATA_DIR] [--day YYYY-MM-DD]
 */
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { runScan, type Runner } from "../src/flow";
import { pool, runJob, today, type Ctx } from "../src/pipeline";
import { SCAN } from "../src/config";
import type { Store } from "../src/store";

const QUEUE_CONCURRENCY = 4;

export class DirStore implements Store {
  constructor(private root: string) {}
  private p = (k: string) => join(this.root, ...k.split("/"));
  async getText(k: string) {
    try {
      return await readFile(this.p(k), "utf8");
    } catch {
      return null;
    }
  }
  async putText(k: string, t: string) {
    await mkdir(dirname(this.p(k)), { recursive: true });
    await writeFile(this.p(k), t);
  }
  async list(prefix: string) {
    const out: string[] = [];
    const walk = async (d: string) => {
      for (const e of await readdir(d, { withFileTypes: true }).catch(() => [])) {
        const f = join(d, e.name);
        if (e.isDirectory()) await walk(f);
        else out.push(relative(this.root, f).split("\\").join("/"));
      }
    };
    await walk(this.root);
    return out.filter((k) => k.startsWith(prefix)).sort();
  }
  async delete(keys: string[]) {
    for (const k of keys) await rm(this.p(k), { force: true });
  }
}

const HEADERS = { "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131 Safari/537.36", "Accept-Language": "en-US" };
async function fetchText(url: string) {
  const r = await fetch(url, { headers: HEADERS });
  if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
  return r.text();
}

if (import.meta.main) {
  const args: string[] = process.argv.slice(2);
  const di = args.indexOf("--day");
  const day = di >= 0 ? args[di + 1] : today();
  const data = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--day") ?? "data/local";
  const c: Ctx = { store: new DirStore(data), fetchText, base: process.env.CWS_BASE ?? SCAN.storeBase, day, run: `local-${day}` };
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
      const res = await pool(jobs.map((j) => () => runJob(c, j)), QUEUE_CONCURRENCY);
      const errors = res.reduce((s, r) => s + (r?.errors ?? 1), 0);
      console.log(`${name.padEnd(18)} ${((performance.now() - t) / 1000).toFixed(1).padStart(6)}s  ${jobs.length} batches, ${errors} errors`);
    },
  };
  console.log("done", await runScan(runner, c));
}
