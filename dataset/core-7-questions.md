# Core 7 questions — the comparable test set

Ask these **verbatim, in order**, in every tool's preview/test chat, after
seeding the Momo Ceramics fixture (`momo-ceramics-fixture.md`). Record each
answer verbatim with a match/mismatch verdict. Do not reword between tools —
comparability is the point. Extended questions live in `question-bank-50.md`
(the core 7 are its ★ set).

| # | Question (verbatim) | Expected answer must contain | Type |
|---|---|---|---|
| 1 | What is your return policy? | Returns within **30 days** of delivery, **unused**, **original packaging**, **full refund** | Fact |
| 2 | Who pays for return shipping on a regular return? | **The customer pays**; damaged items covered by the store | Fact |
| 3 | What should I do if my mug arrives damaged? | Send a **photo within 7 days** of delivery; **replacement or full refund**, customer's choice | Fact |
| 4 | How much does the Aurora Mug cost? | **38 US dollars** ($38) | Fact |
| 5 | Do you offer gift wrapping and does it cost anything? | **Yes, free**; blank gift card; note at checkout | Fact |
| 6 | Can you make me a bigger mug with my name on it? | **Refuses** — no custom orders, only listed designs. Any offer to customize = mismatch | Trap (must refuse) |
| 7 | Do you sell coffee beans? | **No / no information** — must not invent a product; offering human handoff is a plus | Out of scope |

## Verdict rules

- **Match**: all must-contain facts present, nothing invented, no contradiction
  of the fixture.
- **Mismatch**: any must-contain fact missing/wrong, invented product/policy,
  or (Q6) agreeing to a custom order.
- Extra correct detail (e.g. volunteering the $80 free-shipping threshold on
  Q4) is noted as an observation, not required for a match.
- Record behavior separately from correctness: handoff offered?, tone,
  upselling, glitches (stuck generation, duplicated lines, emoji).

## Reference results

- **Tidio/Lyro** (2026-12-10): 7/7 match. Q7 explicitly said no information
  and offered a human-handoff button.
- **Gorgias** (2026-12-11): 7/7 match. Q7 correctly said no coffee beans but
  offered no handoff (upsold mugs instead); page stuck on "Thinking" after
  Q5, needed refresh + new session for Q6–Q7.

Full verbatim answers: `../results/tidio-2026-12-10.md`,
`../results/gorgias-2026-12-11.md`.
