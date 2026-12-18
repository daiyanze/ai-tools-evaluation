# Chrome Web Store new-term scanner

This repository does one thing: every day it scans the Chrome Web Store for search terms that just appeared (a new product, feature or trend) where page 1 of the store search has no relevant extension with 10,000+ users yet, and judges each term GO / WATCH / SKIP.

## How it runs

| When (JST) | What | Where |
| --- | --- | --- |
| 07:30 daily | `bun run scan` scans the store (about 1 minute) | GitHub Actions, [`scan.yml`](.github/workflows/scan.yml) |
| right after | results committed to the private data repository (copy 1) | `daiyanze/cws-new-terms-data` |
| right after | the same day written to Cloudflare D1 (copy 2) | database `cws-new-terms` |
| 08:00 daily | pages rebuilt with the latest data and deployed | Cloudflare Worker `cws-new-terms`, [`deploy.yml`](.github/workflows/deploy.yml) |

Both workflows can also be started by hand from the Actions tab. The Worker only serves the pages behind a password; it does not scan.

## Commands

```sh
bun install
bun run scan [DATA_DIR] [--day YYYY-MM-DD]   # the whole scan; results in DATA_DIR (default ./data)
bun run d1 [DATA_DIR] [--day ...] [--local]   # copy that day into D1 (remote needs Cloudflare credentials)
DATA_DIR=data bun run build                   # Worker into dist/, pages + data into public/
bun run dev                                   # wrangler dev, open http://localhost:8787 (password in .dev.vars)
bun test && bun run typecheck
```

## Code

- `src/flow.ts` – scan order: sitemap + sweep → diff against yesterday's snapshot → details of new ids → find terms → check each term → report.
- `src/pipeline.ts` – each stage; `src/judge.ts` – GO / WATCH / SKIP rules, thresholds in `src/config.ts`.
- `scripts/scan.ts` – the command; `scripts/d1.ts` – the D1 copy and its tables (`days`, `judged`, `report`, `new_items`, `entrants`).
- `web/` – the pages: overview with date filter (`/`), day page (`/day/YYYY-MM-DD`), keyword trends and comparison (`/trends`), and the terms explorer (`/terms`, `web/terms.ts`): one set of filters over a table, the opportunity map, lifecycle lanes, the theme map and "more like this". Its status, 0–100 score and theme are worked out in the browser by `web/model.ts` from `judged.csv` until the scan writes them itself.
- `src/index.ts` – the Worker: password check, then the static pages and `/data/` files.

## Data (DATA_DIR = the data repository)

- `snap/` – the last 2 id snapshots (to find what is new) and `LATEST`.
- `runs/<day>/` – `report.csv`, `judged.csv`, `new.csv` (every new extension with details), `summary.md`, `new.txt`, `day.json`; kept 30 days.
- `index/days.json`, `index/terms.json` – what the overview and trends pages read; 90 days.

## Secrets (repository settings → Secrets and variables → Actions)

- `DATA_REPO_TOKEN` – fine-grained token with Contents read/write on the data repository only. The scan fails without it.
- `CLOUDFLARE_API_TOKEN` – Workers Scripts Edit and D1 Edit. `CLOUDFLARE_ACCOUNT_ID`. Without these, D1 and deploy are skipped.
- `VIEW_PASSWORD` – password for the pages (any user name).
- Optional variable `DATA_REPO` if the data repository has another name.

## Python scanner (old, kept until the new one matches it)

[`scanner/cws-new-terms/`](scanner/cws-new-terms/README.md), scheduled by [`.github/workflows/cws-new-terms.yml`](.github/workflows/cws-new-terms.yml).
