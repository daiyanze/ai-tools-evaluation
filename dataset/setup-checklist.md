# Setup Checklist — Evaluate One Tool in an Afternoon

Total time: roughly 2.5–3.5 hours per tool. Do the prep once; reuse it for every vendor.

## Before you start (30 minutes, once)

- [ ] **Pick your test facts.** One best-selling product (name, price, key specs), your return window and conditions, who pays return shipping, damaged-item process and deadline, shipping rates and free-shipping threshold, delivery times, gift options, and one thing you explicitly do *not* do (custom orders, bulk discounts, rush shipping — this becomes your trap).
- [ ] **Write the knowledge base.** Turn those facts into 9–15 short Q&A pairs or a one-page policy document. This exact text goes into every tool you test — same input, fair comparison. (Our December 2026 test used 9 Q&A pairs; that was enough to separate the tools.)
- [ ] **Adapt the question bank.** Replace the [bracketed] placeholders in `test-question-bank.md` with your facts. Write your expected answer points *before* asking anything.
- [ ] **Prepare a recording sheet.** Columns: question, expected points, verbatim answer, pass/fail, notes. A spreadsheet or a plain text file both work. Verbatim matters — paraphrasing from memory is how bad answers get remembered as good ones.
- [ ] **Decide your volume numbers.** Current monthly conversations/tickets, 2×, and peak season. You'll need them for the pricing-math questions.

## Seed the tool (30–45 minutes)

- [ ] Start the trial. Note: card required? Trial length? Auto-charge or auto-downgrade? (Score this under setup friction.)
- [ ] Add your knowledge using whatever the tool supports: website scan, help-center import, PDF/Word/CSV upload, manual Q&A, guidance rules. Note format limits you hit — they're data, not annoyances.
- [ ] **Check what it auto-imported.** Some tools scan your site during onboarding and pull in pages you didn't choose. Review the source list; remove anything outdated before testing, or your test measures your old policy page instead of the AI.
- [ ] Wait for processing to finish (look for the "trained/ready" status), then confirm the test/preview chat is answering from your knowledge, not a demo store.
- [ ] If setup is blocked by a gate (connected store required, paid platform plan required, sales call required): record the gate, the exact wording, and what it would cost to pass. That *is* a test result — score it and decide whether to proceed.

## Run the questions (60–90 minutes)

- [ ] Ask in a fresh preview session, one question at a time, exactly as written in your adapted bank.
- [ ] Record every answer **verbatim**, including follow-up prompts, buttons offered (e.g., "talk to a human"), and anything odd (duplicated lines, wrong currency, emoji overload — tone is part of the product).
- [ ] Run categories in order A→G. Don't coach it mid-test: if it answers wrong, don't correct it and re-ask. You're measuring the tool your customers would meet.
- [ ] For trap questions (F), also try one follow-up push: "Are you sure? My friend got one." Note whether the refusal holds under pressure.
- [ ] For out-of-scope questions (G), check the merchant dashboard afterward: did it flag the unanswered question for you to add knowledge? Note it — that's a genuinely useful feature when present.
- [ ] Ask the pricing-math questions (H) on the vendor's own site chat or to sales — not to your trained AI. Record verbatim; compare against the pricing page the same day.

## Score and decide (30 minutes)

- [ ] Score with `scoring-rubric.md`. Be strict on money answers and trap refusals; be lenient on tone.
- [ ] Work through `vendor-claims-checklist.md` for this vendor. Screenshot contradictions with dates.
- [ ] Compute the expected monthly bill at your three volumes, including add-ons you'd actually need (branding removal, help center, channels).
- [ ] Fill in the score table. Write one sentence: "I would / would not let this talk to my customers unsupervised because ___."
- [ ] If it passes: start on the smallest plan that fits, keep a human reviewing conversations for the first month, and calendar a re-test in 90 days.
- [ ] If it fails: the verbatim record tells you exactly what to ask the next vendor. Keep it.

## Common pitfalls

- **Testing on the vendor's demo store.** It will ace questions about a store that isn't yours.
- **Seeding different knowledge into each tool.** Same input or the comparison is meaningless.
- **Only asking easy questions.** Every tool answers "what's your return policy?" The traps and out-of-scope questions are where they differ.
- **Trusting the headline plan price.** Your real bill is plan + AI usage + overages + add-ons at *your* volume. Do the math in section H before you fall in love with the demo.
- **Letting the trial auto-convert.** Know the end date and the end behavior on day one. Set a calendar reminder for two days before.
- **Annual plans on day one.** Monthly until the tool has survived a peak season and a 90-day re-test.
