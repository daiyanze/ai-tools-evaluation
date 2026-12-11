# Pre-publish checklist — Pitayan review / comparison

Tool: __________  Series: __________  Date: __________

## Evidence & honesty
- [ ] Evidence pack complete in `results/` (Part 1 audit + Part 2 panel test,
      core 7 answers verbatim with verdicts)
- [ ] Methodology disclosure present: "automated test harness + human
      editorial review"
- [ ] No hands-on claim that didn't happen; sales-gated tools labeled
      analysis-only, no invented scores
- [ ] Vendor claims labeled as claims (resolve rates, competitor assertions);
      estimates labeled as estimates with math shown
- [ ] Contradictions section sourced (page + date for each side)

## Scores
- [ ] Six dimensions scored with one-line justifications tied to evidence
- [ ] **Owner approved scores + verdict** (provisional wording removed only
      after approval)

## Site data & content
- [ ] `src/data/tools/<slug>.json` updated: verified pricing, scores,
      pros/cons, `lastVerified` = today
- [ ] `affiliate.url` empty until the program is actually joined; links via
      `/go/<slug>/` with `rel="sponsored nofollow"`, no bare affiliate links
- [ ] MDX frontmatter passes schema (title/description/pubDate/lastVerified/
      disclosure); Buy if / Skip if + verdict present
- [ ] Affiliate terms recorded with verification level (official / directory /
      unverified) + source + date; directory numbers not quoted as fact

## Build & publish
- [ ] `npm run build` passes; new page present in dist
- [ ] Remote head verified against snapshot sync record before push
- [ ] One-commit snapshot push to `daiyanze/pitayan` main (Signed-off-by);
      sync record appended
- [ ] Cloudflare Pages preview redeployed
- [ ] Live verification: new page 200 with final scores/verdict, index links
      resolve, previous pages still 200

## After publish
- [ ] Series tracker updated (status, score, dates, live URL) and pushed
- [ ] Re-verification due date noted (~90 days): __________
- [ ] Trial expiry / auto-downgrade noted; no card on file anywhere
