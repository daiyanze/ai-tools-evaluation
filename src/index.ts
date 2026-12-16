/**
 * Cloudflare Worker: the daily scan (Workflow + Queue) and the result site (static assets + JSON from R2).
 *
 * - Cron 22:30 UTC (07:30 JST) starts Workflow instance "scan-YYYY-MM-DD".
 * - The Workflow runs flow.ts; each fetch batch goes to the FETCH queue, whose consumers run up to
 *   max_concurrency batches at once (6 connections each), and the Workflow waits for their parts in R2.
 * - Every request needs the password (HTTP Basic, any user name, secret VIEW_PASSWORD).
 *   /api/days, /api/day/<day>, /api/terms: page data · /files/<day>/<file>: downloads ·
 *   POST /api/run: start a scan now · /api/status?id=: progress · anything else: the web app.
 */
import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep, type WorkflowStepConfig } from "cloudflare:workers";
import { SCAN } from "./config";
import { runScan, type Runner } from "./flow";
import { partCount, runJob, today, type Ctx, type Job, type Kind } from "./pipeline";
import { R2Store } from "./store";

export interface Env {
  SCANS: R2Bucket;
  SCAN: Workflow;
  FETCH: Queue<Job>;
  ASSETS: Fetcher;
  VIEW_PASSWORD?: string;
  CWS_BASE?: string;
}

const HEADERS = { "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131 Safari/537.36", "Accept-Language": "en-US" };

async function fetchText(url: string) {
  const r = await fetch(url, { headers: HEADERS });
  if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
  return r.text();
}

const ctxFor = (env: Env, day: string, run: string): Ctx => ({
  store: new R2Store(env.SCANS), fetchText, base: env.CWS_BASE || SCAN.storeBase, day, run,
});

const STEP: WorkflowStepConfig = { retries: { limit: 3, delay: "20 seconds", backoff: "exponential" }, timeout: "10 minutes" };

export class ScanWorkflow extends WorkflowEntrypoint<Env, { day?: string }> {
  async run(event: WorkflowEvent<{ day?: string }>, step: WorkflowStep) {
    const day = event.payload?.day || (await step.do("day", async () => today()));
    const c = ctxFor(this.env, day, event.instanceId);
    const runner: Runner = {
      step: <T>(name: string, fn: () => Promise<T>) => step.do(name, STEP, fn as () => Promise<any>) as Promise<T>,
      dispatch: async (name, jobs) => {
        await step.do(`${name}-enqueue`, STEP, async () => {
          for (let i = 0; i < jobs.length; i += 100) await this.env.FETCH.sendBatch(jobs.slice(i, i + 100).map((body) => ({ body })));
          return jobs.length;
        });
        const want = new Map<Kind, number>();
        for (const j of jobs) want.set(j.kind, (want.get(j.kind) ?? 0) + 1);
        // wait for every batch's part: poll R2 (each poll and pause is its own cached step)
        for (let i = 0; i < 400; i++) {
          const done = await step.do(`${name}-poll-${i}`, async () => {
            for (const [kind, n] of want) if ((await partCount(c, kind)) < n) return false;
            return true;
          });
          if (done) return;
          await step.sleep(`${name}-wait-${i}`, "3 seconds");
        }
        throw new Error(`${name}: batches did not finish in 20 minutes`);
      },
    };
    return runScan(runner, c);
  }
}

function authorized(req: Request, env: Env) {
  if (!env.VIEW_PASSWORD) return false;
  const h = req.headers.get("Authorization") ?? "";
  if (!h.startsWith("Basic ")) return false;
  let given = "";
  try {
    given = atob(h.slice(6)).split(":").slice(1).join(":");
  } catch {
    return false;
  }
  const a = new TextEncoder().encode(given), b = new TextEncoder().encode(env.VIEW_PASSWORD);
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

const TYPES: Record<string, string> = { json: "application/json", csv: "text/csv; charset=utf-8", md: "text/markdown; charset=utf-8", txt: "text/plain; charset=utf-8" };

async function object(env: Env, key: string, maxAge = 60) {
  const o = await env.SCANS.get(key);
  if (!o) return new Response("Not found", { status: 404 });
  const ext = key.split(".").pop() ?? "";
  return new Response(o.body, {
    headers: { "Content-Type": TYPES[ext] ?? "application/octet-stream", "Cache-Control": `private, max-age=${maxAge}`, ETag: o.httpEtag },
  });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    if (!authorized(req, env))
      return new Response("Password required", { status: 401, headers: { "WWW-Authenticate": 'Basic realm="cws-new-terms"' } });
    const url = new URL(req.url);
    const p = url.pathname;
    if (p === "/api/days") return object(env, "index/days.json");
    if (p === "/api/terms") return object(env, "index/terms.json");
    let m = p.match(/^\/api\/day\/(\d{4}-\d{2}-\d{2})$/);
    if (m) return object(env, `runs/${m[1]}/day.json`, 3600);
    m = p.match(/^\/files\/(\d{4}-\d{2}-\d{2})\/(summary\.md|judged\.csv|report\.csv|new\.txt)$/);
    if (m) return object(env, `runs/${m[1]}/${m[2]}`, 3600);
    if (p === "/api/run" && req.method === "POST") {
      const day = today();
      const inst = await env.SCAN.create({ id: `manual-${day}-${Date.now()}`, params: { day } });
      return Response.json({ id: inst.id, status: `/api/status?id=${inst.id}` });
    }
    if (p === "/api/status") {
      const inst = await env.SCAN.get(url.searchParams.get("id") ?? "");
      return Response.json(await inst.status());
    }
    return env.ASSETS.fetch(req);
  },

  async scheduled(_c: ScheduledController, env: Env) {
    const day = today();
    try {
      await env.SCAN.create({ id: `scan-${day}`, params: { day } });
    } catch (e) {
      console.log("scan not started:", e);
    }
  },

  async queue(batch: MessageBatch<Job>, env: Env) {
    for (const msg of batch.messages) {
      const j = msg.body;
      try {
        await runJob(ctxFor(env, j.day, j.run), j);
        msg.ack();
      } catch (e) {
        if (msg.attempts >= 3) {
          // give up: write a failed part so the Workflow stops waiting and reports it
          await env.SCANS.put(`tmp/${j.run}/${j.kind}/${j.k}.json`, JSON.stringify({ ok: false, errors: 1, data: null, error: String(e) }));
          msg.ack();
        } else msg.retry({ delaySeconds: 10 });
      }
    }
  },
} satisfies ExportedHandler<Env, Job>;
