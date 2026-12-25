# Handoff

Rewritten at the end of every task. Last updated: 2026-12-25, autonomous launch run, work items 1–6 done.
**Next step:** work item 7 (three reviews; fix every confirmed finding with a test that fails first), then 8 (staging).
Older detail: docs/HISTORY.md.

## Autonomous launch run (user's brief of 2026-12-24)

Goal: products-in-d1 is launch-ready: built, tested and verified on staging, with only the user's own steps left.

| # | Work item | State |
|---|---|---|
| 1 | Slice 4 stop 1: admin photos click-through | done 2026-12-24 |
| 2 | Slice 4 items 1 (zoom) and 4 ("order accepted", "To call") with click-throughs | done 2026-12-25 |
| 3 | Open code points: site address, Organization data, sitemap, README, cart first-load failure, known bugs | done |
| 4 | Legal pages as drafts, footer links | done |
| 5 | docs/content-proposals.md | done |
| 6 | Production config, reset script (never run), docs/LAUNCH.md | done |
| 7 | Reviews by separate subagents: (a) security, (b) checkout and admin correctness, (c) accessibility and 390 px. Fix every confirmed finding, each with a test that fails before the fix; the rest, with reasons, goes here | in progress |
| 8 | Staging: deploy to staging only, reset its database, rerun the whole staging checklist (headers, cache MISS→HIT and purge, Access redirects, photo upload/zoom/removal and R2 files, a test order to orders@ and team@ only, "To call", wrangler tail CPU, robots.txt, favicon), then archive all test data | open |

Rules of the run:
- No questions: take the option safest for customers and data, record it in DECISIONS, go on.
- Allowed: anything local; commits; pushing products-in-d1; staging deploys; the staging database and bucket; wrangler tail;
  read-only Cloudflare checks.
- Forbidden: deploying the production Worker `karniktochi`; touching the production database or a production bucket; merging
  into or pushing main; deleting any Cloudflare resource; dashboard, DNS, Access, Email Routing or billing changes; creating,
  reading or printing secrets; email to anyone but orders@ and team@karniktochi.com; load tests or anything near the $10
  limit; weakening, skipping or deleting a test to make it pass.
- Before each commit: `npx astro check`, `npm test`, `npm run build`, `npm run check:admin-paths` (they run side by side in about 25 s with
  `npx vitest run --maxWorkers=5`). Browser check on desktop and 390 px. Each new safety check is shown once to fail. Customer
  pages under 10 ms CPU locally. No layout shift.
- Commit after each small step, push and rewrite this file after each work item.
- Final report for a non-programmer: what was done, staging address, results; NEEDS ME, numbered; a click list of at most 10 items
  with a real phone; every review finding and what happened to it; every decision made alone.
