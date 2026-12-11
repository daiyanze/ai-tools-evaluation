# Vendor Claims Checklist

Vendors don't usually lie outright. What they do is let marketing pages, pricing pages, FAQs, and sales chats drift apart — and the version that bills you is the one in the fine print. This checklist catches the drift.

Every pattern below is drawn from contradictions we found in our December 2026 testing of real AI support tools. Examples are labeled as such; the pattern is what you check on any vendor, any time.

## 1. Per-conversation pricing that contradicts itself

- [ ] Find every place a per-conversation / per-interaction price is stated: product page, pricing page, FAQ, comparison table.
- [ ] Ask the vendor's own chat: "Do you charge per conversation?" Compare the answer to the pages.
- [ ] Check whether the unit price varies by plan, and whether the FAQ admits it.

*From our Dec 2026 testing:* one vendor's product page advertised "$0.50 per conversation," while its own AI chat told us "We don't charge a flat rate per conversation" — only plan tiers existed. The other vendor's FAQ stated a flat AI unit price ($0.90 annual / $1.00 monthly), while its plan comparison table listed different per-plan prices ($1.00 / $0.90 / $0.90 / $0.85), and the bundled AI fee on the top annual plan didn't match either number. Three sources, three answers.

## 2. Resolve-rate claims

- [ ] Collect every resolve/automation rate on the site: pricing page, AI product page, homepage, case studies.
- [ ] Note the exact wording: "up to X%" is a ceiling, not an expectation. Ask what the median customer achieves.
- [ ] Ask what counts as "resolved": AI reply sent? Customer confirmed? Ticket closed without human touch? No follow-up within 24h?

*From our Dec 2026 testing:* one vendor claimed "up to 67%" automated resolution on its pricing page and "up to 75%" on its AI product page — same product, same week. Another advertised "60% of tickets auto-resolved" plus "50% automation in 50 days, guaranteed" — ask what the guarantee actually pays out if missed, and in writing.

## 3. Double-counting: one resolution, two quotas

- [ ] Ask directly: "Does an AI-resolved conversation also count against my helpdesk ticket quota?"
- [ ] Check whether AI interactions and helpdesk tickets are separate quotas with separate overage rates.
- [ ] Model the month where the AI works *well*: high automation can drain both quotas faster.

*From our Dec 2026 testing:* one vendor charged per "automated interaction" (only when the AI fully resolves alone — drafts for human review and escalations don't count, which is fair), but every automated interaction *also* counted as a helpdesk ticket. At 500 tickets/month with 60% AI resolution, our math from the vendor's own published rates came to roughly $413/month on a plan whose headline price was $90/month. The headline price assumed the AI barely gets used.

## 4. "Pay only when it resolves" vs the actual structure

- [ ] Is there a bundled quota you pay for whether you use it or not?
- [ ] What happens past the quota: overage per unit, or AI stops answering?
- [ ] If the AI stops: does it hand off gracefully, or go silent on customers?

*From our Dec 2026 testing:* "pay only when it resolves" marketing sat on top of a bundled-quota-plus-overage structure. The other vendor's model stopped the AI at the limit and offered human handoff, resetting monthly — a very different failure mode. Neither is automatically wrong; both must be priced into your decision.

## 5. Overage math

- [ ] Get the overage rate for *your* plan, for *each* quota (tickets, AI interactions, seats, visitors).
- [ ] Cross-check FAQ vs comparison table vs chat answer.
- [ ] Compute your bill at current volume, 2×, and peak season. Include add-ons.

*From our Dec 2026 testing:* helpdesk overage was $0.40/ticket on one plan and $0.36 on higher plans — reasonable, but only findable in the fine print. Add-ons also stacked quietly: branding removal, help center, extra automation visitors, voice/SMS channels each carried their own monthly fee, and one add-on section claimed voice/SMS could be added to "any plan" while the comparison table showed the entry plan excluded.

## 6. Trial and exit terms

- [ ] Trial length; card required or not; auto-charge or auto-downgrade at the end?
- [ ] What tier do you land on after the trial, and what are its limits (conversations, seats, data retention)?
- [ ] Cancellation: effective immediately or end of period? Data export available? When is your data deleted?

*From our Dec 2026 testing:* both vendors offered 7-day trials with no card. One auto-downgraded to a free tier (with 1-day data retention — check what that means for your conversation history). Cancellation terms from one vendor's chat: cancel anytime, paid features until period end, data deleted within 30 days, export available. Get these answers *before* the trial, while you still have leverage.

## 7. Competitor claims in sales chat

- [ ] When a vendor's chat compares itself to a competitor, treat every claim as unverified.
- [ ] Verify the two or three claims that would actually change your decision, on the competitor's own site.

*From our Dec 2026 testing:* one vendor's AI chat told us a competitor's AI "is limited to email." We did not verify that, and neither should you — vendor chats are marketing channels with a text box.

## 8. The vendor's own support

- [ ] Does the vendor run its own AI/chat on its marketing site? Can you ask it the pricing-math questions (H1–H4 in the question bank)?
- [ ] How fast and how accurately does it answer?

*From our Dec 2026 testing:* one vendor's chat answered 10 buyer questions in full — and in doing so revealed the pricing contradiction in section 1 and produced a cost breakdown with duplicated lines. The other vendor had no usable chat widget anywhere on its homepage, pricing page, AI page, demo page, or help center. A company selling AI support that offers no support chat on its own site is telling you something; so is one whose chat can't keep its own pricing straight.

## 9. Setup gates

- [ ] Can you configure and test the AI before connecting your live store?
- [ ] Does setup require a specific platform (e.g., Shopify)? Does installing require a paid plan on that platform?
- [ ] What knowledge formats are accepted (site scan, PDF/Word, CSV, manual Q&A, help-center import)? Any page/size limits? How often does it re-scan?

*From our Dec 2026 testing:* one tool accepted manual Q&A, CSV, PDF, website scans (up to 500 pages), and help-center imports — but not plain .txt upload, which cost us a workaround. The other required a connected Shopify store before AI setup could begin, and Shopify required a paid subscription before the app could be installed. Budget for gates like these in both time and money.

## How to record findings

For each contradiction: screenshot or copy the exact wording, note the page and date, and ask the vendor to confirm in writing which version applies to your account. If sales won't confirm in writing, assume the version that costs you more.
