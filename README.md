# pitayan-eval

Private evaluation skill + dataset for **Pitayan** (pitayan.com), an English
AI-tool review site for small e-commerce merchants. This repo consolidates the
test dataset, methodology, scoring rubric, and evidence packs behind Pitayan's
hands-on reviews so every tool in a series is tested identically and scores
stay comparable.

## How to use

1. Read [`SKILL.md`](SKILL.md) — the full protocol: inputs, two-part test
   (public pricing/claims audit → panel test), account rules, honesty rules,
   scoring, publishing flow.
2. Seed the tool with the identical fixture:
   [`dataset/momo-ceramics-fixture.md`](dataset/momo-ceramics-fixture.md)
   (Shopify test store `3dpb2s-nk.myshopify.com` is the bench; it sells
   nothing).
3. Ask the [`dataset/core-7-questions.md`](dataset/core-7-questions.md)
   verbatim; extend from
   [`dataset/question-bank-50.md`](dataset/question-bank-50.md) if time allows.
4. Record everything in an evidence pack from
   [`templates/evidence-pack-template.md`](templates/evidence-pack-template.md)
   into `results/`, score with
   [`dataset/scoring-rubric.md`](dataset/scoring-rubric.md), hunt
   contradictions with
   [`dataset/vendor-claims-checklist.md`](dataset/vendor-claims-checklist.md).
5. Owner approves scores/verdict, then publish per SKILL.md and gate with
   [`templates/review-checklist.md`](templates/review-checklist.md).

Hard rules, in one line each: owner creates accounts and passwords himself,
agent never registers or pays; methodology disclosed as "automated test
harness + human editorial review"; sales-gated tools are analysis-only, never
fake-tested; affiliate terms recorded with verification level.

## Layout

- `SKILL.md` — the reusable agent skill
- `dataset/` — core 7 questions, 50-question bank, Momo Ceramics fixture,
  scoring rubric, vendor-claims checklist, setup checklist
- `templates/` — evidence pack template, pre-publish review checklist
- `results/` — completed evidence packs (verbatim answers, pricing audits)
- `series/` — per-series trackers (status, scores, affiliate/trial notes)

## Series status

**Series 1 — AI customer support** ([tracker](series/series-1-ai-support.md)):
2 done (Tidio 8.0 on 2026-12-10, Gorgias 7.7 on 2026-12-11 — both 7/7 on the
core questions), 12 self-serve tools pending (eDesk next, then LiveChat,
Intercom Fin, Zendesk AI, Freshdesk Freddy, Crisp, Chatbase, Help Scout,
Richpanel, Re:amaze, Olark, Alhena AI), 6 sales-gated tools in the
analysis-only tier (Yuma AI, Front, Siena AI, Kustomer, Forethought, Decagon).

Later series (email/SMS, reviews/UGC, AI creative, SEO/content,
conversion/personalization, returns/post-purchase, voice/analytics) are
catalogued in the expanded 112-tool list; trackers get added here as each
series starts.
