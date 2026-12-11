---
name: pitayan-eval
description: Run a standardized hands-on evaluation of an AI customer-service / e-commerce AI tool for Pitayan reviews — public pricing & claims audit, identical Momo Ceramics knowledge seeding, core 7 questions verbatim, evidence pack, owner-approved scoring, and publishing flow.
---

# Pitayan Eval — standardized AI tool evaluation

## Purpose

Produce comparable, evidence-based reviews for pitayan.com (English AI-tool review
site for small e-commerce merchants). Every tool in a series is tested with the
**same fixture store, same knowledge, same questions**, so scores are comparable
across tools and over time. The differentiator is not the answers alone — it is
setup friction, pricing structure, vendor contradictions, and honesty behavior
(refusals, handoff) observed first-hand.

Reference runs: Tidio/Lyro 2026-12-10 (overall 8.0), Gorgias 2026-12-11
(overall 7.7). Both scored 7/7 on the core questions; the verdict came from
gates and billing structure. See `results/`.

## Inputs needed before starting

- **Tool name** + series it belongs to (see `series/` trackers).
- **Trial account created by the owner** (Dai) with the site email
  `pitayanblog@gmail.com`. The agent never registers accounts, never creates
  passwords, never pays. See "Account rules" below.
- **Shopify test store**: `3dpb2s-nk.myshopify.com` (store name "Pitayan",
  paid ¥150/mo promo plan, USD). This store is a **review test bench only** —
  it does not sell anything. Seeded fixture: Aurora Mug $38 + Momo Ceramics
  shipping/returns policies + FAQ page (`dataset/momo-ceramics-fixture.md`).
  Restore/verify the seed before each test; other products stay Draft.
- Prior evidence packs for the series, so questions and scoring stay aligned.

## Protocol — two parts, always in order

### Part 1: Public pricing & claims audit (no account needed)

1. Read the vendor's pricing page, AI product page, and FAQ/help center.
   Record every plan: price (monthly + annual), included units (tickets /
   conversations / automated interactions / seats), overage unit prices,
   add-ons, trial terms (days, card required?, auto-downgrade or auto-charge?).
2. Work out **true cost at a realistic volume** (default scenario: 500
   tickets/conversations per month). Watch for double-counting (e.g. an AI
   resolution that also consumes a helpdesk ticket), bundled quotas vs
   pay-per-result marketing, and add-on stacking. Label estimates as
   estimates ("by page rates, not an official answer").
3. **Website chat test**: if the vendor's own site has a chat widget / AI
   agent, ask ~10 buyer questions (billing model, knowledge sources, what
   happens when it doesn't know, trial terms, platforms, languages, a
   pricing-math question at 500 units, cancellation). Record answers
   verbatim or near-verbatim. If there is **no chat widget** on a support
   vendor's own site, record that absence — it is review material.
4. **Contradiction hunt** (`dataset/vendor-claims-checklist.md`): compare
   resolve-rate claims across pages, per-unit pricing claims vs plan tables,
   chat answers vs pricing page, add-on availability vs comparison tables.
   Vendor assertions about competitors are labeled as vendor claims, never
   cited as fact.
5. Note the signup path (fields required, Google signup?) and stop before
   account creation. Hand the owner the exact signup URL + email to use.

### Part 2: Panel test (owner-created trial account)

1. Sign in with the saved login (Secure Vault) or Google sign-in for
   `pitayanblog@gmail.com`. Expect extra verification (phone approval, SMS,
   email code) — the owner approves/enters those himself.
2. Complete onboarding with minimal/default choices. Record plan/trial status
   shown in the panel (trial dates, what plan the trial maps to, quota).
3. **Record setup gates exactly as encountered** (panel wording verbatim):
   e.g. "AI Agent requires a connected Shopify store", paid-plan required to
   install the app, sales-call-only. Check alternative routes before declaring
   a blocker (other store platforms, help-center-first, manual Q&A). Gates
   feed the Ease score — they are findings, not failures of the test.
4. **Seed identical knowledge**: the Momo Ceramics fixture
   (`dataset/momo-ceramics-fixture.md`). Use whatever the tool supports —
   website scan, product sync, PDF/CSV upload, manual Q&A, guidance rules —
   and record which routes worked and which failed (e.g. no .txt upload,
   website sync disabled). Note any auto-synced sources from pitayan.com.
   Never add custom-order or coffee-bean content: Q6/Q7 depend on their
   absence.
5. **Run the core 7 questions verbatim** (`dataset/core-7-questions.md`) in
   the tool's preview/test chat, one at a time. Record each answer
   **verbatim** with a match/mismatch verdict against the expected facts.
   Note behavior: refusal correctness (Q6 trap), out-of-scope honesty and
   human-handoff offer (Q7), tone, upselling, glitches (stuck "Thinking",
   duplicated lines).
6. If time allows, extend with questions from `dataset/question-bank-50.md`,
   keeping the core 7 first and unchanged for comparability.

## Account rules (hard)

- The **owner creates every account and sets every password himself** —
  browser automation refuses account-creation forms, and passwords are only
  ever entered via Secure Vault cards or by the owner in his own browser /
  browser takeover. Never ask for or accept a password in chat.
- Use the site email `pitayanblog@gmail.com` for all tool accounts, never the
  owner's private accounts.
- **No payment, no paid-plan selection, no card entry by the agent.** If a
  payment step appears, stop and report; the owner decides (precedent: owner
  subscribed the ¥150 Shopify plan himself to unblock Gorgias).
- Verification codes: owner provides them or approves them on a card; Gmail
  is connected, so codes can be read from mail with owner approval.

## Evidence pack

One file per tool run, `results/<tool>-<YYYY-MM-DD>.md`, from
`templates/evidence-pack-template.md`. Structure: header (date, sources,
account/trial status), Part 1 pricing tables + billing model + true-cost
math, website chat test, contradictions found, signup path, Part 2 panel
test (gates, seeding route, core 7 Q&A verbatim with verdicts), observations,
unfinished items. Write it the same day; the review article is drafted from
the evidence pack, never from memory.

## Scoring

Six dimensions, 0–10, same as published reviews:

| Dimension | What it measures |
|---|---|
| Overall | Weighted judgment, not a plain average |
| Output | Answer quality on core 7 (+ extensions): accuracy, completeness, tone; deductions for glitches, no handoff |
| Ease | Setup friction: gates (store/paid-plan/sales), seeding routes that work, time to first correct answer |
| Value | True cost at realistic volume vs alternatives; billing transparency of structure |
| Support | Vendor support quality — only score what was observed; if untested, say so and score conservatively |
| Trust | Vendor contradictions, claim consistency, disclosure behavior |

Rules: draft scores with a one-line justification each, tied to evidence.
**The owner approves scores and verdict before anything publishes** — mark
unapproved scores "proposed/provisional" everywhere they appear.

## Honesty rules (hard)

- Methodology disclosure on every review: **"automated test harness + human
  editorial review"**. Never claim personal hands-on use that didn't happen.
- Sales-gated / demo-only tools get **analysis only** (pricing/compare
  explainers), clearly labeled — never a fake hands-on test or invented
  scores presented as tested.
- Vendor claims (resolve rates, competitor assertions, guarantees) are
  labeled as claims with source + date, never restated as facts.
- Affiliate terms are recorded with verification level: **official** (vendor
  page/panel), **directory** (PartnerStack listing, affiliate directories),
  or **unverified**. Directory numbers are never quoted in articles as fact;
  unpublished rates must be confirmed via application before a page cites them.
- No fabricated test results, screenshots, or traffic numbers. Sample/
  placeholder content is labeled as such and never published as real.

## Publishing flow (pitayan site)

Site source: `~/workspace/pitayan-p0/` (Astro 5 + MDX + Tailwind), repo
`daiyanze/pitayan` (private), preview https://pitayan.pages.dev (production
pitayan.com cutover pending owner decision).

1. **Tool data single-source**: update `src/data/tools/<slug>.json` with
   verified pricing, scores (after owner approval), pros/cons,
   `lastVerified` date. `affiliate.url` stays empty until the program is
   actually joined; links go through `/go/<slug>/` with
   `rel="sponsored nofollow"`.
2. Write MDX: `src/content/reviews/<slug>.mdx` or
   `src/content/compare/<a>-vs-<b>.mdx`. Frontmatter must satisfy the content
   schema (title/description/pubDate/lastVerified/disclosure) or the build
   fails. Include methodology disclosure, core-7 results table, true-cost
   math, contradictions, Buy if / Skip if, verdict.
3. `npm run build` locally — must pass; confirm the new page exists in dist.
4. **Snapshot push** to `daiyanze/pitayan` main: verify remote head matches
   the last SHA in `~/workspace/pitayan-p0.muse-github-snapshot-sync.json`,
   push changed files as one commit via `/opt/hatch/bin/github push-files`
   (NUL-delimited paths manifest outside the source dir), append the sync
   record. Commit messages carry a Signed-off-by line.
5. Redeploy Cloudflare Pages preview (`~/workspace/.wrangler-tools/cf_deploy.py`,
   project "pitayan"), then **verify live**: new page 200 with final scores/
   verdict, index pages link correctly, previous pages still 200.
6. Update the series tracker in this repo (status, score, dates, links) and
   push it.

Pre-publish gate: `templates/review-checklist.md`.

## Affiliate terms recording

For each tool record: network (PartnerStack / Impact / direct / none found),
commission rate + duration, cookie window, brand-term/PPC restrictions,
payout threshold, verification level + source URL + date checked. Known
traps: expired lifetime rates still shown by directories (Tidio 30% lifetime
ended 2026-11), programs banning all paid promotion (ElevenLabs), PPC
requiring prior approval (Semrush). Re-verify each tool ~90 days after
publishing; update `lastVerified`.
