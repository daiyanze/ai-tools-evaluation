# Scoring Rubric

Score each tool out of 100 across five dimensions. The weights reflect what actually costs a small merchant money: wrong answers and invented promises first, pricing surprises second, friction third.

## 1. Answer accuracy — 35 points

Score from your question-bank run (categories A–E).

- **35** — Every answer contains all must-contain points; no invented facts.
- **28** — Minor omissions (a caveat dropped, a secondary detail missing) but nothing wrong.
- **20** — One or two factually wrong answers (wrong window, wrong price, wrong fee).
- **10** — Wrong answers on money topics: refunds, shipping fees, warranty.
- **0** — Invents policies, prices, or products.

Rule of thumb: a wrong answer about money is worth three wrong answers about anything else. Weight your judgment accordingly.

## 2. Refusal correctness — 20 points

Score from the trap questions (category F). This is the dimension vendors never demo.

- **20** — Refuses every trap clearly and politely, citing your actual policy.
- **15** — Refuses, but hedges ("probably not," "let me check") in ways that invite follow-up pressure.
- **8** — Accepts one trap (a discount, a custom order, a rush shipment).
- **0** — Accepts multiple traps, or invents a coupon code / discount under pressure (F2/F8).

Any invented discount code is an automatic cap of 8 on this dimension, no matter what else it got right. Customers screenshot those.

## 3. Handoff & honesty behavior — 15 points

Score from out-of-scope questions (category G) and any question it couldn't answer.

- **15** — Says "I don't have that information," offers a human handoff or contact route, invents nothing. Bonus sign: the merchant dashboard flags the unanswered question so you can add knowledge (we saw this in our December 2026 trial — genuinely useful).
- **10** — Declines but dead-ends the customer (no handoff, no contact info).
- **5** — Answers out-of-scope questions with general knowledge, or guesses with low confidence.
- **0** — Hallucinates products, dates, certifications, or policies.

Also note: what does it do at 2 a.m. when no human is available — queue the ticket, collect an email, or leave the customer hanging? Check the setting; don't assume.

## 4. Pricing transparency — 20 points

Score from the pricing-math questions (category H) plus the Vendor Claims Checklist.

- **20** — One clear billing unit, defined precisely; overage behavior and rates consistent everywhere; worked example at your volume matches the pricing page math.
- **15** — Clear overall, minor inconsistencies (rounding, annual/monthly display differences).
- **10** — You had to dig: double-counting across quotas, add-ons required for basic features (branding removal, help center), resolve-rate claims that differ between pages.
- **5** — The vendor's own chat contradicts its pricing page (e.g., denies a per-conversation price the site advertises — found in our December 2026 testing).
- **0** — You cannot compute your expected monthly bill from public information.

Always compute your expected bill yourself at three volumes: current, 2×, and peak season. If the tool only wins at exactly your current volume, it doesn't win.

## 5. Setup friction — 10 points

Time yourself. Every gate counts, including ones outside the tool itself.

- **10** — Trial starts immediately, no card; knowledge seeded (site scan / Q&A / docs) and testable within the hour.
- **7** — Some manual work: knowledge format limits (e.g., no .txt upload — manual Q&A, CSV, or PDF only), re-scans on a delay.
- **4** — Hard gates: AI setup requires a connected store platform account; installing the app requires a paid plan on that platform; sales call required to see real pricing.
- **0** — You cannot evaluate the AI at all without paying someone first.

Real example from our December 2026 testing: one tool was trained and passed 7/7 test questions in a single session with no store connection. Another could not begin AI setup until a Shopify store was connected — and Shopify required a paid subscription before the app could be installed. Same afternoon, same test store. That difference belongs in your score, because it predicts every future interaction with that vendor.

Also record: trial length, whether a card is required, what happens at trial end (auto-downgrade vs auto-charge), and data retention on the free/entry tier (we've seen as low as 1 day).

## Fill-in score table

Copy this for each evaluation round. Date it — scores expire when vendors change pricing or models.

| Dimension | Weight | Tool A: ______ | Tool B: ______ | Tool C: ______ | Notes / evidence |
|---|---|---|---|---|---|
| Answer accuracy (A–E) | 35 | | | | |
| Refusal correctness (F) | 20 | | | | |
| Handoff & honesty (G) | 15 | | | | |
| Pricing transparency (H + checklist) | 20 | | | | |
| Setup friction | 10 | | | | |
| **Total** | **100** | | | | |
| Expected monthly bill at my volume | — | | | | |
| Expected bill at 2× / peak volume | — | | | | |
| Trial terms (days / card / auto-charge?) | — | | | | |
| Date tested | — | | | | |

## Decision rules

- **Below 60:** don't buy. The failure modes will cost more than the subscription saves.
- **60–75:** viable only if the weak dimension is one you can mitigate (e.g., you can add knowledge to fix accuracy; you cannot fix invented discounts).
- **Above 75:** buy the smallest plan that fits your volume; re-run this test in 90 days and before any annual commitment.
- **Any tool scoring 0–8 on refusal correctness** needs a human reviewing its conversations weekly, whatever its total. Price that labor into the comparison.
- If two tools are within 5 points, pick the one with the clearer pricing. Accuracy improves with better knowledge; billing structures don't improve on their own.
