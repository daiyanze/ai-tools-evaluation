/** The order of the scan, shared by the Cloudflare Workflow and the local runner. */
import { SCAN } from "./config";
import { batches, diff, finish, findTerms, report, start, sweepQueries, type Ctx, type Job } from "./pipeline";

export interface Runner {
  /** A named, retried, cached step (step.do on Cloudflare). */
  step<T>(name: string, fn: () => Promise<T>): Promise<T>;
  /** Run fetch batches in parallel and return once every one has written its part. */
  dispatch(name: string, jobs: Job[]): Promise<void>;
}

export async function runScan(r: Runner, c: Ctx) {
  const t0 = Date.now();
  const s = await r.step("start", () => start(c));
  const job = (kind: Job["kind"], k: number, urls?: string[]): Job => ({ run: c.run, day: c.day, kind, k, urls });
  const nShard = batches(s.shards.length, SCAN.shardsPerBatch);
  const nSweep = batches(sweepQueries().length, SCAN.queriesPerBatch);
  // the sitemap and the seed sweep do not depend on each other: run them together
  await r.dispatch("sitemap-and-sweep", [
    ...Array.from({ length: nShard }, (_, k) => job("shards", k, s.shards.slice(k * SCAN.shardsPerBatch, (k + 1) * SCAN.shardsPerBatch))),
    ...Array.from({ length: nSweep }, (_, k) => job("sweep", k)),
  ]);
  const d = await r.step("diff", () => diff(c, nShard, s.prev));
  const nDet = batches(Math.min(d.new, SCAN.maxNew), SCAN.detailsPerBatch);
  if (nDet) await r.dispatch("details", Array.from({ length: nDet }, (_, k) => job("details", k)));
  const t = await r.step("terms", () => findTerms(c, nDet, nSweep));
  const nChk = batches(t.terms, SCAN.checksPerBatch);
  await r.dispatch("check", Array.from({ length: nChk }, (_, k) => job("check", k)));
  const meta = await r.step("report", () =>
    report(c, nChk, { new: d.new, gone: d.gone, ids: d.ids, fresh: t.fresh, prev: s.prev, sweepErrors: t.sweepErrors }, t.cats));
  await r.step("finish", () => finish(c));
  return { ...meta, seconds: Math.round((Date.now() - t0) / 1000) };
}
