# Cloudflare Worker version of the scan

The same daily scan as `../scan.py`, run as a Cloudflare **Python Workflow** (Workers Paid plan).
The cron starts one Workflow instance a day at 22:30 UTC (07:30 JST). The Workflow runs about 80
small steps (sitemap shards, per-letter diff, details of new ids, seed searches, term detection,
page-1 checks, verdicts). Each step stays within a few seconds of CPU and a few hundred requests,
which is why this needs the paid plan: the free plan allows 50 requests and 10 ms CPU per step.

Data lives in the R2 bucket `cws-new-terms`:

| key | what |
| --- | --- |
| `snap/<day>/<a-p>.txt` | sorted extension ids from the sitemap, by first letter (today's and the previous one are kept) |
| `runs/<day>/` | `index.html`, `summary.md`, `judged.csv`, `report.csv`, `new.txt` (kept 30 days) |
| `latest.json` | counts of the last finished run |
| `index/days.json`, `index/terms.json` | per-day counts and per-term daily metrics (90 days), for the overview and trends |

The Worker also serves the results, behind a password (HTTP Basic, any user name, the password is the `VIEW_PASSWORD` secret):

- `GET /`: overview: pick a day, filter a date range, daily counts and one row per day
- `GET /trends`: keyword trends: every checked term with a status (new / rising / flat / taken / not seen today), sparkline, filters and sorting, and a chart comparing up to 3 terms
- `GET /runs/<day>/index.html`: one day's result page with charts
- `GET /runs/`: earlier days
- `POST /run`: start a scan now (`?max_queries=100` for a quick test)
- `GET /status?id=...`: progress of a run

## Files

- `src/entry.py`: Worker and Workflow entry points, R2 store, cron, web pages
- `src/pipeline.py`: the steps (shared logic comes from `../cws.py`, `terms.py`, `check.py`, `judge.py`, `seeds.py`)
- `build.sh`: copies those shared modules into `src/` (run before deploy or a local run)
- `local_run.py`: runs the same steps under plain Python with a folder instead of R2
- `wrangler.jsonc`: cron, CPU limit, R2 and Workflow bindings

## Deploy

Deploys run from GitHub Actions (`.github/workflows/deploy-worker.yml`) on every push to `main` that touches the scanner.
It needs three repository secrets:

- `CLOUDFLARE_API_TOKEN`: an API token made from the "Edit Cloudflare Workers" template
- `CLOUDFLARE_ACCOUNT_ID`: the account id shown on the Workers & Pages overview
- `VIEW_PASSWORD`: the password for the result pages

By hand: `./build.sh && uv run pywrangler deploy` (needs uv, Node and `wrangler login`).

## Test locally

```sh
./build.sh
python3 local_run.py /tmp/scan-data --max-queries 100
```

The first run has no previous snapshot, so it finds no new ids; the second day onwards it does.
