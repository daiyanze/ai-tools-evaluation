# Chrome Web Store new-term scan

Finds search terms that just appeared in the Chrome Web Store (a new product, feature or trend) where page 1 of the store search has no relevant extension with 10,000+ users yet. Those are the windows where a new extension can still rank.

Why daily: on the WhatsApp sound-sticker wave (late 2026-11), extensions published on day 0 to 1 reached 6,000 to 30,000 users in about two weeks; ones published 4+ days later stayed under 110. A weekly scan sees a wave too late.

## How it works

1. `snapshot.py` downloads the store sitemap (about 400,000 extension ids), saves it, and lists ids that are new since the previous snapshot.
2. `scan.py` reads the detail page of each new id (name, users, rating, publisher, creation date).
3. `sweep.py` runs the seed searches from `seeds.py` (host products x actions, such as "claude export") plus `extra_terms.txt`, to see what is ranking now.
4. `terms.py` finds name words and phrases concentrated in extensions launched in the last 45 days that were rare before.
5. `check.py` reads page 1 of the store search for every candidate term and every line of `watch_terms.txt`.
6. Output in `data/runs/YYYY-MM-DD/`: `report.csv` (one row per term, open terms first) and `summary.md` (top 30).

Standard library only, Python 3.10+. No API keys. It reads the public store pages the way a browser does, with a few parallel requests and retries.

## Run

Locally: `python3 scanner/cws-new-terms/scan.py` (about 20 to 40 minutes). Data goes to `scanner/cws-new-terms/data/` (git-ignored). The first run only builds the baseline snapshot; new ids show from the second run on.

On GitHub: `.github/workflows/cws-new-terms.yml` runs every day at 07:30 JST, and can be started by hand from the Actions tab (Run workflow). The previous snapshot is kept in the Actions cache. Each run shows the summary table on the run page and attaches `report.csv` as an artifact for 30 days.

## Reading a row

A term is worth a look when `n_10k_plus` is 0, new entrants already have a few hundred to a few thousand users, and `newest_age_days` is small. Many new entrants with almost no users usually means generated spam: skip it.

## Tuning

- Add new host products or actions to `seeds.py`.
- Add terms to check every run to `watch_terms.txt` (one per line).
- `SWEEP_SECONDS` limits the seed sweep (default 1500). `KEEP_SNAPSHOTS` sets how many snapshots stay on disk (default 2).
