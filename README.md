<div align="center">

<img src="docs/assets/logo.svg" width="72" height="72" alt="Nichedawn logo">

# Nichedawn

**Spot new Chrome Web Store niches on day one, while the window is still open.**

A daily scan finds terms that just appeared in the store (a new AI model, a new feature, a new trend),<br>
counts the extensions already named after each one, and scores how early you still are.

![Bun](https://img.shields.io/badge/runtime-Bun-000?logo=bun&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178c6?logo=typescript&logoColor=white)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers%20%2B%20D1-f38020?logo=cloudflare&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/schedule-daily%2007%3A30%20JST-2088ff?logo=githubactions&logoColor=white)
![License: MIT](https://img.shields.io/badge/license-MIT-c2410c)

[How it works](#how-it-works) · [Quick start](#quick-start) · [Self-hosting](#self-hosting) · [Configuration](#configuration) · [Roadmap](#roadmap) · [Contributing](#contributing)

</div>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/terms-map-dark.png">
    <img src="docs/screenshots/terms-map-light.png" width="860" alt="The Terms page: status and score filters above the opportunity map, with the matching terms listed on the right">
  </picture>
</p>

## Why

In the Chrome Web Store, timing decides almost everything. On the WhatsApp sound-sticker wave (late 2026-11), extensions published on day 0 to 1 reached **6,000 to 30,000 users in about two weeks**; ones published 4+ days later stayed **under 110**. "Remove Google Sidebar", nine days after the feature shipped, got 4,000 users in 15 days, and later copies got 8 to 17.

A weekly look sees a wave too late. Nichedawn looks every morning and tells you which terms are still worth building for.

## Features

- **Daily new-term detection.** Diffs the whole store sitemap against yesterday's (about 400,000 extensions), reads every new listing, and finds words and phrases that suddenly cluster in fresh launches.
- **Polite by design.** Reads only the sitemap and public extension detail pages, names itself with its own User-Agent, keeps 4 requests in flight and backs off on errors. A full run takes about 8 minutes.
- **A verdict for every term.** Each term is judged **GO** (build now), **WATCH** (look by hand) or **SKIP**, with the reasons written out, plus a 0–100 early score.
- **Terms explorer** at `/terms`. One filter bar shared by five views:
  - **Table**: sortable list, best score first.
  - **Opportunity map**: age against leader growth; drag a box to select, or jump to the sweet spot.
  - **Lanes**: terms grouped by lifecycle status, with today's moves marked.
  - **Theme map**: terms grouped by the product they ride on (ChatGPT, Claude, Gemini, …).
  - **More like this**: pick a term and find others that look the same at the same age.
- **A home page that says what to build today.** The three best openings of the latest scans, each in plain words (what is there, how many days are left), with one button that copies the prototype prompt.
- **Scan log, day pages and keyword trends**: new extensions per day, by category, and every checked term day by day for up to 90 days.
- **Instant check** at `/check`. Type any term and get the scan's verdict for it now: the extensions with the term in their name, how new they are and how fast they grow.
- **Term brief** at `/term?t=<term>`. One page per term: timing, who is there, what they leave open, the words rivals use, all read off the store data.
- **Prototype prompt.** One button on every brief copies a prompt for a coding agent (Claude Code, Cursor, …) with the term, the rivals and the limits that keep a new extension reviewable.
- **Wins** at `/wins`. Extensions built from a term found here, with their users day by day.
- **Openings.** A term is flagged when its biggest extension left the store, has had no update for a year, or is rated under 3.5.
- **Track record** at `/record`. Every term the scan flagged, with its leader's users 7, 30 and 90 days later, hits and misses alike, and a table of what entrants got by how late they launched. Nothing on it is picked by hand.
- **This week** at `/week`. The last seven days on one page: new GO and WATCH terms, the leaders that grew most, the openings.
- **Store activity** at `/store`. The whole store in three boards: new listings, extensions that left, and extensions gaining users.
- **Extensions** at `/items`. Look up any extension the scan has read by name, id or store address, and see its user counts over time.
- **Publishers** at `/devs`. Who is behind the new extensions, and who launches in bulk.
- **Alerts.** An Atom feed at `/feed.xml`, plus an optional daily Slack message and e-mail, for terms that became GO or WATCH and for new openings.
- **MCP endpoint and downloads.** `/mcp` lets an AI assistant read the scan and run the instant check; `/export` lists every file (CSV and JSON) you can download.
- **Shareable filters.** Every filter lives in the URL.
- **Light and dark themes**, following the system setting.
- **Two copies of every result**: committed to a data repository and written to Cloudflare D1.
- **Pluggable evidence.** An optional extra data source can add extensions to any term; with nothing plugged in, nothing changes.

<details>
<summary>More screenshots</summary>
<br>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/overview-dark.png">
  <img src="docs/screenshots/overview-light.png" width="860" alt="The home page: the three terms most worth building today, each in plain words with a button that copies a prototype prompt">
</picture>
</details>

## How it works

```mermaid
flowchart LR
    A[Store sitemap<br>~400k ids] --> B[Diff with<br>yesterday's snapshot]
    B --> C[Read detail pages<br>of new extensions]
    C --> D[Find terms that<br>cluster in new launches]
    W[Watch list] --> E
    D --> E[Collect the extensions<br>named for each term]
    X[Extra data source<br>optional] -.-> E
    E --> F[Judge<br>GO / WATCH / SKIP]
    F --> G[(Data repo)]
    F --> H[(Cloudflare D1)]
    G --> I[Pages rebuilt and<br>deployed to the Worker]
```

For each term the scan looks up the extensions whose name contains it (from the sitemap names and a catalog of detail pages it has read before), reads the ones it does not know yet, and keeps them as the day's evidence. The verdict is then worked out from that evidence alone, so it can be re-run without touching the store.

### Daily schedule

| When (JST) | What | Where |
| --- | --- | --- |
| 06:30 | `bun run scan` checks the sentinels, runs the whole scan, then the rolling re-read | GitHub Actions, [`scan.yml`](.github/workflows/scan.yml) |
| right after | results committed to the private data repository | `daiyanze/nichedawn-data` |
| right after | the same day written to Cloudflare D1 | database `nichedawn` |
| 08:00 | extra data taken in (if any), pages rebuilt and deployed | Worker `nichedawn`, [`deploy.yml`](.github/workflows/deploy.yml) |
| 09:30 | the Worker checks that today's results are in D1 | cron trigger, [`src/watch.ts`](src/watch.ts) |

Both workflows can also be started by hand from the Actions tab. The Worker only serves pages (behind a password); it never scans.

### Health checks

The parser finds its fields by their place in the store's data, so a store redesign would not crash the scan: it would write wrong numbers. Three checks guard against that and against a store that refuses us ([`src/health.ts`](src/health.ts)):

- **Sentinels.** Before anything else the scan reads six old, well-known extensions and compares launch date, publisher and user count with what is known. Fewer than four reading as known stops the scan; nothing is saved.
- **Sitemap.** A list more than 5% shorter than the previous snapshot is a partial answer (everything missing would count as delisted). The scan stops.
- **The day.** After the results are written, `runs/<day>/health.json` lists the problems: more than 10% of the pages of one kind failed, the sitemap grew more than 5% in one step, or the store refused the re-read. The results are kept, and the last step of `scan.yml` (`bun run health`) fails the run.

A failed run is the alarm: GitHub e-mails the repository owner. Two more checks catch a scan that never ran: the daily deploy fails when today's results are missing, and the Worker's cron trigger looks for today in D1 and posts to Slack or by e-mail (the same secrets as the alerts; without them it only writes to the Worker's log).

### Verdicts

The rules in [`src/judge.ts`](src/judge.ts) come from what was observed in the store in 2026-11/12. In order:

| Check | Result |
| --- | --- |
| Off-limits category (downloaders, DRM, VPN/ad block, social scraping) | SKIP |
| A relevant extension named for the term already has 10,000+ users | SKIP, taken |
| Many new entrants with almost no users | SKIP, generated spam |
| Ten or more entrants and a leader with 3,000+ users | SKIP, crowded |
| First entrant more than 14 days old, or more than 4 days old with a big leader | SKIP, late |
| Followers no longer grow | SKIP, the wave is closed |
| Fresh (4 days or less) with a fast leader or real demand | **GO** |
| Score of 30 or more | **WATCH** |

The score adds up how early the term is (up to 40), how fast the leader grows (up to 40) and whether followers grow too (up to 20). Terms that need hardware to test are capped at WATCH.

### Statuses on the Terms page

| Status | Meaning |
| --- | --- |
| New | the first entrant is at most 7 days old |
| Heating | entrants are gaining users every day |
| Crowded | too many entrants already |
| Taken | a relevant extension has 10,000+ users |
| Suspected spam | many entrants, almost no users |
| Dormant | no entrants, or nothing is moving |

For now the status, the 0–100 score and the theme are worked out in the browser by [`web/model.ts`](web/model.ts) from the day's `judged.csv`, until the scan writes them itself.

## Quick start

Requires [Bun](https://bun.sh) 1.x. Wrangler comes with the dev dependencies.

```sh
bun install

# scan one day; results go to DATA_DIR (default ./data)
bun run scan [DATA_DIR] [--day YYYY-MM-DD]

# build the Worker into dist/ and the pages + data into public/
DATA_DIR=data bun run build

# serve locally at http://localhost:8787 (password in .dev.vars)
bun run dev

# copy a day into D1 (--local for the local database; remote needs Cloudflare credentials)
bun run d1 [DATA_DIR] [--day YYYY-MM-DD] [--local]

# pull the optional extra data for a day out of D1, then judge the day again (no store requests)
bun run extra [DATA_DIR] [--day YYYY-MM-DD] [--local]
bun run judge [DATA_DIR] [--day YYYY-MM-DD]

# send the day's alerts to Slack and/or by e-mail (--dry prints them instead)
bun run notify [DATA_DIR] [--day YYYY-MM-DD] [--dry]

# exit 1 when a day's scan is missing or had problems (see Health checks)
bun run health [DATA_DIR] [--day YYYY-MM-DD]
```

### Backfill: read the whole store once

The daily scan only reads extensions that are new or that match a term, so it knows the launch date and full name of a small part of the store. The backfill reads the detail page of every extension once, on your own machine:

```sh
# read every extension into ./backfill (about 415,000 pages, 4 at a time; roughly half a day)
bun run backfill [OUT_DIR] [--limit N] [--connections N]

# copy the result into the data repository's checkout and into D1
bun run backfill:import [OUT_DIR] [DATA_DIR] [--local] [--no-d1] [--no-data]
```

`backfill` can be stopped with Ctrl-C and run again: it goes on where it stopped, and tries failed pages again. Each page read is one line in `OUT_DIR/items.jsonl`; ids the store no longer shows go to `OUT_DIR/gone.txt`. It stops by itself after 40 failed pages in a row. `backfill:import` writes `DATA_DIR/backfill/items-<a..p>.csv` (commit and push the data repository yourself) and fills the D1 tables `items` and `users`; it needs `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` unless `--local` or `--no-d1` is given. Both keep the newer reading of an extension, so importing twice is safe.

After the backfill, the daily scan keeps the store-wide data current by itself: once the day's results are written it reads again a thirtieth of the store (`REFRESH.cycleDays`), and a seventh of the extensions launched in the last 90 days, chosen from the id so no ledger is needed. That is about 14,000 pages and 25 minutes a day. It is bounded (`REFRESH.maxMinutes`, two tries a page, and it stops when a batch mostly fails), so it cannot cost the day its results.

To preview with real data, clone the data repository and point `DATA_DIR` at it.

### Tests

```sh
bun test            # pipeline, verdict rules and the Terms page model
bun run typecheck   # server and web code
```

CI ([`ci.yml`](.github/workflows/ci.yml)) runs the typecheck, the tests and the build on every pull request and on `main`.

## Project layout

```text
.
├── src/                  scan pipeline and the Worker
│   ├── flow.ts           scan order: sitemap, diff, details, terms, lookups, evidence, report
│   ├── pipeline.ts       each stage of the scan
│   ├── judge.ts          GO / WATCH / SKIP rules
│   ├── extra.ts          the optional extra data source
│   ├── gaps.ts           openings: delisted or stale leaders
│   ├── brief.ts          the term brief and the prototype prompt
│   ├── record.ts         days left, follow-up readings, track record
│   ├── weekly.ts         the week in one page
│   ├── devs.ts           publishers and bulk launchers
│   ├── alerts.ts         what is new on a day; feed, Slack and e-mail text
│   ├── names.ts          the store's name list, as the instant check reads it
│   ├── live.ts           the instant check
│   ├── items.ts          extensions by name or id, from D1
│   ├── boards.ts         new, gone and rising extensions of the whole store, from D1
│   ├── mcp.ts            the MCP endpoint
│   ├── limit.ts          per-visitor limits on the API paths
│   ├── health.ts         sentinels and the day's health (is the scan to be trusted?)
│   ├── watch.ts          the Worker's daily check that the scan arrived
│   ├── config.ts         watch terms, User-Agent and every threshold
│   └── index.ts          Worker: password check, then pages, /data/, /api/check, /api/items, /api/item, /api/board, /feed.xml and /mcp
├── web/                  the site (bundled by Bun, no framework)
│   ├── app.ts            router, scan log (/stats), day and trends pages
│   ├── home.ts           home page: today's three picks
│   ├── terms.ts          Terms explorer and its five views
│   ├── extras.ts         instant check, alerts-and-data page, openings block
│   ├── brief.ts          term brief page, Wins page
│   ├── kit.ts            starter kit of a term and its .zip (no DOM, tested)
│   ├── more.ts           Publishers and This week pages
│   ├── item.ts           Extensions search and one extension's page
│   ├── store.ts          Store activity page
│   ├── itemchart.ts      the user-count chart (no DOM, tested)
│   ├── model.ts          status, score, theme and filters (no DOM, tested)
│   └── app.css
├── scripts/
│   ├── scan.ts           bun run scan
│   ├── judge.ts          bun run judge
│   ├── extra.ts          bun run extra
│   ├── notify.ts         bun run notify
│   ├── health.ts         bun run health
│   ├── d1.ts             bun run d1, and the D1 tables
│   └── build.ts          bun run build
├── test/                 bun test
└── .github/workflows/    scan, deploy, ci
```

## Data

`DATA_DIR` is a clone of the data repository.

| Path | Contents | Kept |
| --- | --- | --- |
| `snap/` | the last two sitemap snapshots (one `id<TAB>slug` per line) and `LATEST` | 2 snapshots |
| `catalog/items.json` | every extension whose detail page has been read, with when it was first seen | rolling |
| `runs/<day>/` | `evidence.json` (the extensions found for each term), `report.csv`, `judged.csv`, `new.csv` (every new extension with details), `summary.md`, `new.txt`, `gaps.json` (openings), `briefs.json`, `day.json` | 30 days |
| `extra/<day>.json` | optional extra evidence, `{ "<term>": [Item, ...] }` | as written |
| `index/days.json`, `index/terms.json`, `index/wins.json` | what the overview, trends and Wins pages read | 90 days |
| `runs/<day>/refresh.csv`, `gone.txt` | the extensions the rolling re-read got that day (the backfill's columns), and the ids that left the sitemap | 30 days |
| `backfill/items-<a..p>.csv` | every extension read by `bun run backfill`: name, users, rating, category, created, updated, site, publisher id, the one-line summary, day read | until the next backfill |

D1 tables: `days`, `judged`, `report`, `new_items`, `entrants`, `gaps`, `extra_items` for the extra data source, `items` (one row per extension: filled by the backfill, then kept current by each day's new extensions and re-reads), `items_gone` (ids that left the store, with the day), and `users` (an extension's user count, one row each time it changed).

### Extra data source

Anything that knows which extensions belong to a term can add them. Write rows to the D1 table `extra_items(day, term, source, items)`, or drop `extra/<day>.json` into the data directory. The deploy job pulls the day's rows into that file with `bun run extra`, re-judges with `bun run judge` and republishes; an extension listed both ways counts once. With no rows, nothing happens. Details are at the top of [`src/extra.ts`](src/extra.ts).

### Instant check

`GET /api/check?term=<term>` judges any term with the rules of the daily scan, and the `/check` page shows the answer. The build writes the store's name list (every id with the words of its name, from the latest snapshot and the catalog) to `/data/names/`; the Worker finds the extensions with every word of the term in their name, takes the numbers the scan read that day from the catalog, and reads the store page of the others, at most `SCAN.matchCap` (60) pages per check, as `USER_AGENT`. An answer is cached for a day per term. Set the Worker variable `LIVE_CHECK` to `off` to answer from the catalog only. If you remove the password, put a rate limit in front of `/api/check` first.

### Term brief and prototype prompt

`report` writes `runs/<day>/briefs.json`, one brief per checked term ([`src/brief.ts`](src/brief.ts)): the product the term is about, days since the first entrant and days left before the rules call it late, the five biggest extensions with users, age, rating, last update and publisher, the leader's visible weak points, and the words rivals put next to the term. `/term?t=` shows it; for a term no scan has checked, the page falls back to the instant check. Nothing calls a language model: the brief says what the store shows, not what reviews say.

The prototype prompt is the same data in a fixed template, with the limits spelled out (Manifest V3, fewest permissions, no data leaves the browser) and an empty "what makes mine different" section to fill in before running it. The MCP tool `get_brief` returns the brief and the prompt.

### Wins

List the extensions built from a term in `BUILT` in [`src/config.ts`](src/config.ts) (`{ id, term, note? }`). The scan reads each one's page daily and keeps its user count in `index/wins.json`; `/wins` shows when the term was first seen, when the extension launched and how its users moved.

### Openings

Three signals, written to `runs/<day>/gaps.json` and shown on the day page:

- **Delisted**: an extension with `GAP.minUsers` (1,000) or more users left the store since the previous snapshot. Only extensions the scan has read before can be reported, so coverage grows with the catalog.
- **Stale leader**: the biggest extension of a term has `GAP.minUsers` or more users and no update for `GAP.staleDays` (365).
- **Low-rated leader**: the biggest extension of a term has `GAP.minUsers` or more users and a rating under `GAP.lowRating` (3.5) from at least `GAP.minRatings` (10) ratings.

### Extensions

`/items` finds extensions by the words of their name, by id or by store address, and `/item?id=` shows one: its listing facts, the user counts kept for it as a chart and a table, the change over a week and a month, whether it left the store, and the publisher's other extensions. These two pages are the only ones the Worker answers from D1 ([`src/items.ts`](src/items.ts): `GET /api/items?q=` and `GET /api/item?id=`, each cached for an hour); `wrangler.jsonc` binds the database by name.

The scan does not read every extension every day. One launched in the last `REFRESH.recentDays` (90) days is read about every `REFRESH.recentCycleDays` (7) days, any other about every `REFRESH.cycleDays` (30), and a count is kept only when it changed, so the chart has a point per change seen, not per day. A name search walks the `items` table from the biggest extension down until it has 30 matches, which for a rare word is the whole table (about 415,000 rows read); if you remove the password, put a rate limit in front of `/api/items`.

To try it locally: `bun run d1 <DATA_DIR> --day <day> --local` fills the local database that `bun run dev` serves from.

### Store activity

`/store` shows three boards of the whole store, each the top `BOARD.rows` (100), from `GET /api/board?kind=new|gone|rising` ([`src/boards.ts`](src/boards.ts), D1, cached for an hour):

- **New listings**: extensions that joined the store's public list in the latest scan, the last 7 or the last 30 scan days, the ones with most users first. Some were made long before they were listed, so the launch date is next to the listing day.
- **Left the store**: extensions missing from the list since a day in the window, biggest first. Only extensions the scan had read have a name to show; the count covers all of them. One the scan has read again since is not listed.
- **Rising**: an extension's latest user count against the one before it, when the latest is at most `BOARD.risingDays` (8) days old and the two are at most `BOARD.risingGap` (35) days apart. Ordered by users gained, or by growth rate among extensions that had `BOARD.rateFloor` (100) or more users. The two readings can be a day or a month apart, so the board also gives the gain a day.

### This week and Publishers

The build writes two more files from the data directory:

- `data/record.json` and `data/index/payoff.json` ([`src/record.ts`](src/record.ts)): the track record. A term is listed from the first day it was GO or WATCH; the scan checks it again once it is 7, 30 and 90 days past that day (at most 60 such terms a day), and the record keeps the leader's users at each point. The payoff table groups the entrants of today's waves by how many days after the first one they launched. The same file works out the days left on a term page: until the first launch is 14 days old, or until the leader reaches 1,000 users at its current pace, whichever is sooner. `/record` shows it; the MCP tool `get_record` returns it.
- `data/weekly.json` ([`src/weekly.ts`](src/weekly.ts)): over the seven days up to the latest scan, the terms that became GO or WATCH (one line per term), the 15 terms whose leader gained most users (terms held by a 10,000+ extension are left out), and the openings. `/week` shows it; the MCP tool `get_week` returns it.
- `data/devs.json` ([`src/devs.ts`](src/devs.ts)): publishers with two or more extensions in the catalog. A publisher with `DEVS.bulkLaunches` (5) or more launches in `DEVS.days` (30) and a median under `DEVS.bulkMedianUsers` (20) users is marked as launching in bulk. Only the publisher's id and display name are kept. `/devs` lists them and `/dev?id=` shows one; the brief links each rival's publisher.

### Alerts

An alert is a term that became GO or WATCH (or went from WATCH to GO), or a new opening, compared with the day before.

- **Feed**: `/feed.xml` (Atom, last 30 days), behind the same password (HTTP Basic).
- **Slack**: set the secret `SLACK_WEBHOOK_URL` to an incoming webhook.
- **E-mail**: set `RESEND_API_KEY`, `ALERT_EMAIL_FROM` and `ALERT_EMAIL_TO` (comma-separated); mail goes through [Resend](https://resend.com), which needs a verified sender domain.

The deploy job sends both once a day after the pages are up. Set the variable `SITE_URL` so alerts link back to the site.

### MCP

`POST /mcp` is an MCP server over HTTP with eleven tools: `list_days`, `get_day`, `get_term`, `get_brief`, `get_week`, `get_record`, `get_alerts`, `get_store_activity`, `find_extension`, `get_extension` and `check_term`. Send the password as `Authorization: Bearer <password>`:

```sh
claude mcp add --transport http nichedawn https://<your-worker>/mcp --header "Authorization: Bearer <password>"
```

## Configuration

Everything tunable lives in [`src/config.ts`](src/config.ts).

| Setting | What it controls |
| --- | --- |
| `WATCH_TERMS` | terms checked every day whatever the detection finds |
| `HOSTS` | well-known products; the Terms page groups terms by them |
| `USER_AGENT` | how the scan names itself to the store; **change it in a fork** to point at your own repository |
| `SCAN` | batch sizes, requests in flight, retries, the daily caps (`maxNew`, `maxTerms`, `matchCap`), retention days |
| `JUDGE` | every verdict threshold (taken, fresh, late, spam, crowded, …) |
| `BUILT` | extensions built from a term found here, followed on the Wins page |
| `GAP`, `DEVS`, `CHECK` | thresholds for openings and bulk publishers; limits of the instant check |
| `OFF_LIMITS`, `NEEDS_DEVICE` | categories that are always skipped, or capped at WATCH |

The API paths are limited per visitor by the `ratelimits` bindings in [`wrangler.jsonc`](wrangler.jsonc): 10 instant checks a minute, and 60 requests a minute for the extension lookups, the boards and MCP together ([`src/limit.ts`](src/limit.ts)). Over the limit the Worker answers 429. The counts are per Cloudflare location, so they are approximate.

### Secrets

Set under repository **Settings → Secrets and variables → Actions** (needed only to run the scheduled scan and deploy in your own fork).

| Name | Needed for |
| --- | --- |
| `DATA_REPO_TOKEN` | fine-grained token with Contents read/write on the data repository only; the scan fails without it |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | Workers Scripts Edit and D1 Edit; without them D1 and deploy are skipped |
| `VIEW_PASSWORD` | password for the pages (any user name) |
| `SLACK_WEBHOOK_URL` (optional) | daily alerts to Slack |
| `RESEND_API_KEY`, `ALERT_EMAIL_FROM`, `ALERT_EMAIL_TO` (optional) | daily alerts by e-mail |
| `SITE_URL` (variable, optional) | the site's address, used for links in alerts |
| `DATA_REPO` (variable, optional) | the data repository as `owner/name` (default `daiyanze/nichedawn-data`) |

## Roadmap

- [x] Daily scan in GitHub Actions, results in the data repository and D1
- [x] Overview, day pages and keyword trends
- [x] Terms explorer: table, opportunity map, lanes, theme map, more like this
- [x] Scan from the sitemap and detail pages only, with its own User-Agent
- [x] Optional extra data source
- [ ] The scan writes status, 0–100 score and tags itself (replacing the in-browser stand-in)
- [ ] Keep daily user counts so trends and "more like this" use real history
- [ ] Theme clustering beyond the product list
- [x] Instant check, openings, alerts (feed, Slack, e-mail), MCP endpoint and downloadable data
- [x] Term brief, prototype prompt and Wins page
- [x] Low-rated leader signal, Publishers and This week pages
- [x] Extension pages with user counts over time
- [x] Store activity: new, gone and rising extensions
- [ ] Self-serve e-mail subscriptions (needs a sender domain)
- [ ] Custom domain, then rename the Worker, D1 and data repository to Nichedawn
- [ ] Public site without the password

## Self-hosting

You can run your own copy on a free GitHub account and a Cloudflare account with Workers and D1.

1. **Fork** this repository, set `USER_AGENT` in `src/config.ts` to name your fork, and create an empty **data repository** for the results.
2. **Add the secrets** listed under [Secrets](#secrets). Set the `DATA_REPO` variable to your data repository as `owner/name`.
3. **Run the scan** once from the Actions tab (`scan`), then `deploy`. From then on both run every morning.
4. Open the Worker URL and sign in with `VIEW_PASSWORD`.

The D1 database `nichedawn` is created on the first run. The first scan only records a baseline snapshot; new extensions and terms show from the second day on.

Please scan politely: keep the defaults in `SCAN`, run at most once a day, keep to the sitemap and detail pages, and respect the store's terms and `robots.txt`.

## Contributing

Issues and pull requests are welcome.

- Open an issue first for anything bigger than a small fix, so we can agree on the approach.
- Keep pull requests focused; run `bun run typecheck && bun test && bun run build` before pushing (CI runs the same).
- Rule changes in `src/judge.ts` or `web/model.ts` need a test in `test/` and a sentence on the store evidence behind them.
- Do not commit scan data or secrets.

## License

[MIT](LICENSE) © 2026 Nichedawn
