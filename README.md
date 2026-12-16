# Chrome Web Store new-term scanner

This repository does one thing: every day it scans the Chrome Web Store for search terms that just appeared (a new product, feature or trend) where page 1 of the store search has no relevant extension with 10,000+ users yet, and judges each term GO / WATCH / SKIP.

## Cloudflare Worker (TypeScript, bundled with Bun)

The scan runs on Cloudflare Workers (paid plan). Bun is only the bundler, test runner and local runner; the code runs on the Workers runtime.

- `src/flow.ts` – scan order: sitemap + sweep → diff against yesterday → details of new ids → find terms → check each term → report.
- `src/index.ts` – Workflow (`ScanWorkflow`, one durable step per stage), Queue consumer (fetch batches, 6 consumers × 6 connections), cron 07:30 JST, and the password-protected pages/API.
- `src/judge.ts` – GO / WATCH / SKIP rules; thresholds are in `src/config.ts`.
- `web/` – the pages: overview with date filter (`/`), day page (`/day/YYYY-MM-DD`), keyword trends and comparison (`/trends`).
- Data lives in the R2 bucket `cws-new-terms`: `snap/` (2 id snapshots), `runs/<day>/` (report.csv, judged.csv, summary.md, new.txt, day.json, kept 30 days), `index/` (days.json, terms.json, 90 days).

### Commands

```sh
bun install
bun test                 # judge rules
bun run typecheck
bun run build            # dist/index.js + public/
bun run local data/local --day 2026-12-16   # whole scan on this machine, results in data/local
bun run dev              # wrangler dev (local Workflow, Queue, R2)
```

### Deploy

`.github/workflows/deploy.yml` deploys on every push to `main`. It needs these repository secrets (it skips when they are missing):

- `CLOUDFLARE_API_TOKEN` – "Edit Cloudflare Workers" template, plus Queues Edit and R2 Edit.
- `CLOUDFLARE_ACCOUNT_ID`
- `VIEW_PASSWORD` – password for the pages (any user name).

A scan can be started by hand with `POST /api/run` (Basic auth).

## Python scanner (old, kept until the Worker matches it)

[`scanner/cws-new-terms/`](scanner/cws-new-terms/README.md), scheduled by [`.github/workflows/cws-new-terms.yml`](.github/workflows/cws-new-terms.yml) daily at 07:30 JST.
