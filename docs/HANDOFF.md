# Handoff

Rewritten at the end of every task. Last updated: 2026-12-24, autonomous launch run **paused by the user (power off)**
during work item 2. Work item 1 is done; no code is half-written.
**Next step:** work item 2, slice 4 step 1a (the 2,400 px zoom size), see "Autonomous launch run" below.

## Autonomous launch run (user's brief of 2026-12-24)

Goal: products-in-d1 is launch-ready: built, tested and verified on staging, with only the user's own steps left.
The user is not available for questions during the run. Work list, in this order:

1. **DONE.** Slice 4 stop 1 (admin photos: Undo, drag order): click-through in Chrome, desktop and 390 px with
   emulated touch; fix what is found. Results below.
2. **NEXT, nothing built yet.** Slice 4 item 1 (zoom, with the 2,400 px size) and item 4 ("order accepted" texts,
   "To call" / "Called", the no-email test), exactly as in DECISIONS 2026-11-26 and docs/slice-4-plan.md. Do the
   stop 2 and stop 3 click-throughs too.
3. Everything in "Open before launch", "To do" and "Known bugs" that is code: `site` in the Astro config,
   Organization JSON-LD, sitemap (and the Sitemap line in robots.txt with LAUNCH=1), the old README launch
   checklist, the /api/cart-lines first-load failure, anything else there that doesn't need the user.
4. Legal pages: pages, routes and footer links (Общи условия, Политика за поверителност, Право на отказ / връщане,
   Доставка и плащане); a cookie notice only if the site sets non-essential cookies. Draft Bulgarian texts for cash
   on delivery, the 14-day right of withdrawal and courier delivery, consistent with DECISIONS (an order is accepted
   when placed; the customer pays shipping to the courier). Visible banner "ЧЕРНОВА – не е правно проверена" at
   the top of each, and out of the sitemap, until the user removes the banner. Company details (name, ЕИК, address)
   as clearly marked placeholders.
5. List every bracketed placeholder text on the site, with a proposed Bulgarian text for each, in
   docs/content-proposals.md. Leave the site texts themselves unchanged.
6. Production preparation, config only, nothing deployed: the production environment in wrangler.jsonc (bucket
   karniktochi-media, MEDIA_BASE_URL https://media.karniktochi.com, custom domain karniktochi.com, empty Access
   values clearly marked); a script that resets the production database and applies all migrations (write it, NEVER
   run it); docs/LAUNCH.md, an exact numbered runbook saying which step is the user's (dashboard) and which is
   Claude's.
7. Reviews, each by a separate subagent that has not seen the work: (a) adversarial security: checkout, admin, photo
   upload, Access/Origin, caching, robots/noindex, secrets; (b) code review of checkout and the admin: lost orders,
   wrong stock or prices, data loss; (c) accessibility and phone layout of every customer page at 390 px. Fix every
   confirmed finding, each with a test that fails before the fix. Unconfirmed or won't-fix findings, with the reason,
   go in HANDOFF.
8. Staging: deploy to staging only. Reset the staging database (test data only) and apply all migrations. Rerun the
   whole staging checklist: headers, cache MISS→HIT and purge, Access redirects, photo upload/zoom/removal (check
   the R2 files), a test order to orders@ and team@karniktochi.com only, the "To call" flow, wrangler tail CPU
   numbers, robots.txt and favicon. Then archive all test data again.

Rules the user set for this run:
- No questions: take the option safest for customers and data, record it in DECISIONS (date, one-line reason), go on.
- Allowed: anything local; commits; pushing products-in-d1; staging deploys; anything on the staging database and
  bucket; wrangler tail; read-only Cloudflare checks.
- Forbidden, no matter what: deploying the production Worker `karniktochi`; touching the production database or a
  production bucket; merging into or pushing main; deleting any Cloudflare resource; dashboard, DNS, Access, Email
  Routing or billing changes; creating, reading or printing secrets or API keys; email to any address other than
  orders@ and team@karniktochi.com; load tests or anything that could approach the $10 limit; weakening, skipping or
  deleting a test to make it pass. If only something forbidden would help: stop that item, write here what the user
  must do, go on with the next.
- Before each commit: `npx astro check` (0 errors), `npm test`, `npm run build`, `npm run check:admin-paths`. Browser
  check on desktop and at 390 px. Every new safety check is shown once to fail when what it guards is broken.
  Customer pages under 10 ms CPU locally. No layout shift.
- Commit after each small step, push after each work item, rewrite HANDOFF after each work item.
- Final report (here too), for a non-programmer: what was done, staging URL, test/build results; NEEDS ME, numbered
  (real products/photos/texts, the content proposals, legal review and company details, the accountant's answer on
  fiscal receipts for cash on delivery, the production dashboard steps from LAUNCH.md, the launch); a click list of
  at most 10 items for staging, with a real phone (drag photos, zoom, a test order); all review findings and what
  happened to each; every decision made alone (also in DECISIONS).
- Also asked for: slow commands should finish sooner. Run independent checks at the same time, without skipping any
  or overloading the computer. What worked: astro check, `npx vitest run --maxWorkers=4`, and build followed by
  check:admin-paths, side by side (20–25 s). With vitest's default workers next to the others, a test timed out.

### Work item 1: results (2026-12-24)

Checked in Chrome on a scratch worktree with its own local data (since removed; the user's local database was not
touched): 5 uploads; remove with Undo; remove and wait (gone after about 11 s); unsaved typing kept; mouse drag up and
down; Move down twice; alt text; a wrong photo list refused (409); a photo removed elsewhere, then Move: refused, the
list restored; at 390 px with synthetic touch events: the photo doesn't drag, the handle does, Escape restores, remove
then reload keeps it gone, no sideways scroll. **Not checked: a real phone.**
Found and fixed, commit "Admin photos: a dragged row moves when its edge passes…":
- On a phone the rows are about 505 px tall and swapping two needed a 690 px drag; now 280 px (test added).
- The hidden screen-reader line still offered Undo after the photo was deleted. No automated test for this one, and
  the fix was not rechecked in the browser.
Also: the test suite went from 37 s to 17 s (one Miniflare per test file, a fresh database per test).

### Work item 2, step 1a: worked out, not written

- `src/lib/photo-sizes.ts`: a 2,400 side only when the long side is at least 2,100 px (at min(long side, 2,400));
  2.5 MB cap for that file, `UPLOAD_MAX_BYTES` 5 MB.
- `src/lib/photo-upload.ts`: 1 to 4 files, and the messages and comments that say 3.
- `src/lib/photos.ts`: cap `photoSrcset` at 1,800 by default (the thumbnails' srcset in `ProductView.astro` and
  `ProductPhoto.astro`'s default have no cap today), plus the `galleryPhotos()` helper from the plan.
- `src/scripts/admin-photos.ts`: make the extra size; the hint in `PhotoManager.astro` names 2400 px. Idea: if the
  2,400 file is over its cap, upload without it instead of refusing the photo.
- Test fixtures default to 2,400 px wide photos, so tests expecting 3 sizes or 3 R2 objects will expect 4.

## Branches

- `main`: `b98643f`, same as `origin/main`. Not deployed: the live site still runs `fa78e84`.
- `products-in-d1`: pushed to origin at this stop. **Not deployable to production:** `wrangler.jsonc` names
  the R2 bucket `karniktochi-media`, which doesn't exist on Cloudflare, and no production deploy happens
  before `media.karniktochi.com` exists (DECISIONS, 2026-10-30, recorded 2026-11-24). Staging (`env.staging`)
  is fully configured: staging.karniktochi.com, media-staging.karniktochi.com, its database id and Access.
- Temporary worktrees: none. The `--host` dev server is stopped (you no longer need it).
- **Workers Paid is on** (user, 2026-11-25), with a $2 budget alert and a $10 spending limit.

Deploys are manual with wrangler. Pushing to GitHub is only a backup and builds nothing (DECISIONS,
2026-10-30). The live site is the Worker `karniktochi` at karniktochi.kalekcho.workers.dev. karniktochi.com
is active on Cloudflare (nameservers moved from Namecheap, 2026-11-25); production will later be
karniktochi.com and media.karniktochi.com.

## Launch checklist (also in CLAUDE.md)

Launch needs **both**: delete `public/_headers` (static assets) **and** build with `LAUNCH=1`
(`LAUNCH=1 npm run build`). Without `LAUNCH=1`, every Worker response keeps `X-Robots-Tag: noindex, nofollow`
(`src/lib/robots.ts`, via `src/middleware.ts`) and every page keeps the noindex meta tag; demo products also
stay visible. Then attach karniktochi.com, then turn off workers.dev.

## Slice 4 status: stop 1 (items 2 + 3, admin photos), clicked through by Claude 2026-12-24

What changed on the edit page's Photos section (with JavaScript; without it everything is as before):
- **Remove** (no "…", no confirmation): the photo disappears, the others renumber, and "Photo 3 removed.
  Undo" shows for 10 s (focus moves to Undo). The real delete (`POST …/photos/remove/`: D1 batch, then R2
  and the purge in `waitUntil`) is sent when the time is up, when you leave the page (`pagehide`, keepalive),
  or before any other photo change (move, drag, upload). Switching tabs doesn't send it early.
- **Reload right after removing:** the next page load could be rendered before the delete finished and show
  the photo again; the page now keeps the ids for the tab (sessionStorage), hides those rows on the next load
  and sends the delete again (a repeat is harmless).
- **Drag and drop:** the ⠿ handle (mouse: also the photo; touch: the handle only, so the page scrolls).
  Escape cancels. Saved at once (`POST …/photos/order/`, the full list; refused with nothing changed if the
  photos changed in another tab, and the list goes back). Move up/down also save without a reload, focus
  stays on the moved photo's button.
- **Alt text** saves without a reload. **New uploads** get the full row at once; the "Reload the page" note is
  gone. The "Published without photos" warning comes and goes with the count.
- Unsaved typing in the product form is never touched by any of this.

Checked by me in Chrome (astro dev from a scratch worktree on :4322, its own local data; your local
database untouched), with real requests: remove → Undo (nothing deleted after 11 s; focus back on Remove;
typing kept); remove → wait (row there at 5 s, gone at 11 s, all 3 files 404); remove → reload with a dirty
form (the "leave?" prompt cancelled the reload: nothing sent, then the timer deleted it); remove → reload with
a clean form (sent on pagehide: row and files gone, and the reloaded page doesn't show it); mouse drag to
the top (saved, new main photo); keyboard Move down ×2 (focus kept); touch emulation: dragging from the photo
does nothing, from the handle reorders and saves; Escape mid-drag restores; remove then Move at once
(removal sent first, then the order); alt text; a dropped PNG upload (full row, ids filled in); a stale page
(another request removed a photo, then Move: refused, list restored, message); 390 px (no sideways scroll);
no-JS move form (303) and remove confirmation still work; the JSON endpoint without Origin → 403.
Bugs found and fixed during the check: the drag ended early (moving the row dropped the pointer capture; now
captured by the list), and the reload case above.

**Your click-through (stop 1):** desktop and phone. On a real phone: dragging by the handle, page scrolling
over the photos, Undo, and the iPhone case of closing the tab during the 10 s (the photo may stay if Safari
skips `pagehide`; that is the safe direction).

## Slice 3 status: built, all 6 steps done

### Since stop 2

- **Photo frame white** whenever a photo is shown (cards, product page, thumbnails, cart, admin); beige
  `--photo` only for the no-photo placeholder (your decision, DECISIONS 2026-11-24; commit `3d40b3e`). Frames
  with a photo get `.has-photo` (in the markup; in the cart, set by the script when the line has a photo).
  Checked in Chrome by computed background: product page main photo, listing cards (all 23 local cards:
  class matches photo presence), cart (photo line white, no-photo line beige; your cart restored), admin
  thumbnail.
- **Step 5, speed** (docs/slice-3-report.md; commits `d69c354`, `964d62e`): `seed-perf.mjs` adds photo rows
  (3 per product, 12 on perf-450..452, none on perf-011/012); `profile.mjs` measures the product page with
  12/3/no photos and the photo upload. **All customer pages under 10 ms JS+GC** (highest: listing 9.5 / 8.1).
  **Upload: 18–22 ms** (admin; under the Workers Paid decision). The ~200 test uploads were removed again
  (0 rows, 0 objects left in the throwaway bucket).
- **Step 6, docs and staging config:** `env.staging` in `wrangler.jsonc` (Worker `karniktochi-staging`,
  database `karniktochi-staging`, bucket `karniktochi-media-staging`, r2.dev `MEDIA_BASE_URL`, replaced on 2026-11-25); checked
  that `CLOUDFLARE_ENV=staging` builds a config with those bindings, and that the normal build is unchanged
  (`karniktochi`, production bindings). Nothing created on Cloudflare. CLAUDE.md (photos, staging, perf
  scripts), plan status, this file.

## Staging setup

### Done by you (2026-11-25)

- Workers Paid on ($2 budget alert, $10 spending limit).
- D1 database `karniktochi-staging` (id `64a85747-ebc3-4524-bb6c-6189bdc7ad98`), still empty.
- Bucket `karniktochi-media-staging` with custom domain media-staging.karniktochi.com; r2.dev off.
- Access application "Karnik Tochi staging admin" on staging.karniktochi.com/admin (team domain
  karniktochi.cloudflareaccess.com).
- Resend: domain karniktochi.com added in the EU region; DNS verification in progress. No API key yet.
- Mail: the sender is orders@karniktochi.com (was porachki@). Cloudflare Email Routing forwards orders@
  (customer replies; customer emails carry no Reply-To) and team@ (shop notifications) to your mailbox.
  The Resend inbox is deleted; Resend only sends (DECISIONS 2026-11-25).

### Done by me (2026-11-25), nothing remote touched

- `env.staging` in `wrangler.jsonc`: database id, bucket, `MEDIA_BASE_URL` https://media-staging.karniktochi.com,
  `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD`, sender `orders@karniktochi.com`, a custom-domain route
  for staging.karniktochi.com, and `workers_dev: false` (Access covers only the custom domain).
- Checked: `CLOUDFLARE_ENV=staging npm run build` writes `karniktochi-staging` with those bindings and the
  route; `npx wrangler deploy --dry-run` lists them (uploads nothing). The normal build is unchanged
  (`karniktochi`, production database, media.karniktochi.com, Access empty).
- Read-only: the Worker `karniktochi-staging` doesn't exist yet. Wrangler refuses a Worker's first deploy
  while a required secret (`RESEND_API_KEY`) is unset, so the key goes in before the deploy (step C).

### After your "go", in this order (production Worker `karniktochi` and its database never touched)

A. **Done 2026-11-25** (0001–0003 applied; tables orders, order_items, products, variants, stock, product_photos;
   6 demo products published, 6 variants, 6 stock rows, 0 orders, 0 photos). **Me, staging database:** `npx wrangler d1 migrations apply karniktochi-staging --env staging --remote`
   (0001–0003), then list its tables and count products. 0002 inserts the 6 demo products (demo-1…6), so
   staging starts with those.
B. **Seeding: none.** The 6 demo products are enough to test; you add real ones in the admin, and "Archive
   all demo products" is on the checklist. `seed-dev.sql` is written for the local database (it deletes all
   products) and isn't used on staging unless you ask.
C. **Done 2026-11-25** (you set the key; `secret list` shows `RESEND_API_KEY`). **You, Resend key, then your own terminal** (not the `!` prefix, so nothing of it reaches the chat):
   1. resend.com → API Keys → Create API Key. Name `karniktochi-staging`, Permission **Sending access**,
      Domain **karniktochi.com**. Copy the key (`re_…`; shown once).
   2. In a terminal in the project folder: `npx wrangler secret put RESEND_API_KEY --name karniktochi-staging`.
      Wrangler says the Worker doesn't exist and asks to create it: answer yes (an empty placeholder
      Worker; no route, no bindings). Paste the key at the hidden prompt.
   3. Tell me "key set". I check with `npx wrangler secret list --name karniktochi-staging` (names only).
   Emails fail until Resend shows the domain as Verified; the rest of staging works without it.
D. **Done 2026-11-25**, version `79b3fb7c-6ff2-4c1c-be5b-63c66b7d1bb6` from `1bc5e77`. Bindings: D1
   `karniktochi-staging`, R2 `karniktochi-media-staging`, sender orders@, Access values. First look: home 200
   with the 4 published-card demo products, `/admin/` → 302 to the Access login on
   karniktochi.cloudflareaccess.com, karniktochi-staging.kalekcho.workers.dev → 404, production
   karniktochi.kalekcho.workers.dev still 200 (untouched). `dist/` rebuilt as production afterwards.
   **Finding:** Worker-rendered pages have no `X-Robots-Tag` header: `public/_headers` only applies to static
   assets (favicon has it; production's `/` has it because main's home is static). Pages are still hidden by
   `<meta name="robots" content="noindex, nofollow">` (Layout.astro, until `LAUNCH=1`), so not indexable.
   Open: add the header in middleware for Worker responses while hidden (needs a redeploy), and the launch
   checklist must also cover `LAUNCH=1`, not only deleting `_headers`. Original step: **Me, staging deploy:** `CLOUDFLARE_ENV=staging npm run build && npx wrangler deploy`. This uploads the
   site to `karniktochi-staging`, attaches staging.karniktochi.com (Cloudflare creates the DNS record; the
   deploy fails if a DNS record for that name already exists) and keeps workers.dev off. Then
   `npm run build` again, so `dist/` is the production build. Then a first look: home over HTTPS,
   `X-Robots-Tag` present, /admin/ gives the Access login.
E. **Staging checklist** below, you and me.

### Staging checklist results (2026-11-25, version `5c83c247-8258-44d8-8032-85ef752b7145` from `ea52fb9`)

Done by me without logging in:
- **Item 3, noindex:** fixed in `ea52fb9` (Worker adds `X-Robots-Tag: noindex, nofollow` to every response
  until `LAUNCH=1`). `curl -sI`: `/`, `/produkti/demo-1/`, `/kolichka/`, `/produkti/`,
  `/kategoriya/gotvarski/`, a 404 page and `/api/stock` all carry it.
- **Item 5 (anonymous part), Workers Cache:** `/produkti/demo-2/` three times: `cf-cache-status: MISS`, then
  `HIT` (age 1), `HIT` (age 2). Cart is `BYPASS` (`no-store`), as intended.
- **Item 4 (anonymous part), Access:** GET `/admin/`, `/admin/products/`, `/%61dmin/`, `//admin/`, GET and POST
  `/admin/products/demo-1/photos/`, POST `/admin/products/demo-1/`: all 302 to the Access login, never 200.
  A cross-site POST (`Origin: https://evil.example`) without login is also stopped by Access (302). The
  logged-in cross-site case (403 from the middleware) needs your Access cookie: your item 6.
- **Photos bucket:** media-staging.karniktochi.com returns 404 for a missing object, for `/`, `/?list-type=2`
  and `/?prefix=products/`; no listing.
- **Items 7/11 (customer pages), real CPU** from `wrangler tail karniktochi-staging --format json`
  (`cpuTime` per request; read-only), cache bypassed with a unique query string, 6 demo products,
  10 requests each: home median 12 ms (2–30), product page 8.5 ms (4–14), listing 6 ms (3–23), cart 0 ms
  (0–1). A first round of 5 gave similar spreads, with the highest values on fresh isolates. Higher than
  local (all under 10 ms JS+GC in docs/slice-3-report.md) for the home page; fine under Workers Paid, and
  cached pages don't run the Worker.

You, logged in through Access (12:39–13:59 UTC), recorded by me with `wrangler tail` (74 requests, every
outcome `ok`, no exceptions, no log lines):
- **Item 5, product save and purge:** demo-1 saved (POST 303 → `?msg=saved`), quick edit from the products
  list (POST 303 → `?saved=demo-1`); the next home and product page requests ran the Worker (purged).
- **Item 9, photos:** 2 uploads (201, 201) on demo-1; one removed (`?msg=photo-remove`). The staging database
  has one photo row left (`ph_29b8f921b8df`, `products/demo-1/9e31149e91ecaaae`, 400/900/1200), and its three
  files load from media-staging.karniktochi.com (200, image/webp). **Not checked:** that the removed photo's
  files are gone. Its key was in the deleted row, and listing the bucket needs a token (my attempt with
  wrangler's login token was blocked; I didn't work around it). You: R2 → karniktochi-media-staging →
  Objects → `products/demo-1/` should hold exactly 3 objects, all starting `9e31149e91ecaaae-`.
- **Item 6, email:** 2 cash-on-delivery orders (POST /api/orders 201, 201). The checkout logs every failed
  email with `console.error`; none was logged, so Resend accepted all 4 emails. Receipt in your mailbox
  (customer email, team@ notification, a reply reaching you through orders@) is yours to confirm.
  Both orders are still `new` (stock for demo-1 stays reserved; harmless, all demos are archived).
- **Archive all demo products:** POST 303 → `?archived=6`; staging now has 6 archived demo products and
  nothing published. Next home, listing and category requests ran the Worker (purged).
- **Item 8, real phone:** you said done; no notes reached me.
- **Item 4, logged-in cross-site POST:** skipped by you on purpose (covered locally by the admin-origin tests
  and `check:admin-paths`).

**CPU on Cloudflare, per step** (`cpuTime`, ms; one value per request; few products, so lists are small):

| Step | CPU ms | Local (slice 2/3 reports) |
|---|---|---|
| Admin products list (GET) | 39, 21, 16, 5, 23, 8, 14, 19, 22 (median 19) | 11–15 |
| Admin product edit page (GET) | 18, 26, 30, 8, 6, 23, 27 | |
| Product save (POST) | 12, 7; photo remove 5 | 12.6–15.9 |
| Quick edit (POST) | 7 | |
| Photo upload (POST) | 6, 3 | 18–22 |
| Archive all demo products (POST) | 21 | |
| Checkout submit (POST /api/orders) | 5, 4 | 9–15 |
| Thank-you page | 11, 16 | |
| Cart lines (GET /api/cart-lines) | 16, 1, 1, 0 | |
| Shop pages (uncached) | home 3–17, product 13–24, listing 8–21, category 12 | under 10 |

The POSTs are cheaper on Cloudflare than locally. The admin GET pages are the most expensive, up to 39 ms
(the first request of the session). All are far below the Workers Paid limit (30 s).

### Steps 1–3 (stop 1)

Plan: `docs/slice-3-plan.md` (approved; decisions recorded there and in DECISIONS on 2026-11-24).

- **Commits this session:** `55c8a9f` type error fix (photoHash), `63f379b` home text (own commit),
  `c02de40` decisions recorded, `a22f463` step 1, `f729504` step 2, `0eb9781` + `39fbbbb` step 3.
- **Step 1, data layer:** the early work in `86b371d` was kept and adapted to the JPEG fallback: a
  `format` column (`webp`|`jpeg`) in 0003, `.jpg` keys and `image/jpeg` for JPEG photos, `src/lib/jpeg.ts`
  and `src/lib/image-info.ts` (format by magic bytes; EXIF noticed). Tests: `photos.test.ts`,
  `image-info.test.ts`, `migration-0003.test.ts`.
- **Step 2, server:** `POST /admin/products/{slug}/photos/` (`src/lib/photo-upload.ts`): 1–3 files,
  WebP or JPEG by bytes, one format per photo, long sides as expected, same proportions, per-file caps and
  3 MB in total, files carrying EXIF refused; then the cap and duplicate checks in `addPhoto`; purge.
  Photo move/remove/alt actions on the edit page, with purging. `/dev-media` route injected only by
  `astro dev` (`src/dev/media-route.ts`, `src/lib/media-base.ts`); not in the build. `check:admin-paths`
  covers the endpoint (GET and POST: 403).
- **Step 3, admin UI:** `PhotoManager.astro` below the product form, `src/scripts/admin-photos.ts`
  (decode, halving resize to 400/900/1800, WebP 0.82 or JPEG 0.85 when the canvas can't make WebP,
  one at a time, XHR progress). Move/remove (with confirmation)/alt work without JavaScript. New uploads
  appear at the end of the list; moving them etc. needs a reload (the page isn't reloaded for you, so
  unsaved typing in the product form is kept). "Published without photos" warning.
- **Not in the plan, added:** the server refuses files with EXIF (JPEG APP1 Exif segment, WebP EXIF
  flag), so location data can't be stored even by a client that skips the canvas. Photo messages are
  shown in the Photos section rather than at the top.
- **Local database:** 0003 was re-applied to the local D1 (dropped and re-run; it had no photo rows) to
  get the `format` column. No remote database or bucket was touched.

### Checked by me in Chrome (astro dev from a scratch worktree on :4322, its own local data)

- 4 files at once: 3000×1500 PNG → Done (WebP 400/900/1800); 300×200 → "Photo too small"; a .txt →
  "Not an image file."; 1000×1250 → Done, sizes 400/900/1250 (no upscaling).
- Safari simulated (`toBlob` patched to return PNG for WebP): the photo is stored as JPEG, shown
  "· JPEG", transparent areas on white.
- Cap: 10 more files picked at 2/12: 8 Done, then "Not added: this product already has 12 photos.";
  input disabled, "12 of 12".
- Move down, Remove (confirmation, then "Photo removed.", 11 of 12), Save alt text.
- Changed a price, uploaded a photo, then clicked Save: "Saved.", no conflict message, price stored.
- HEIC-named file → the HEIC message; published product without photos → the warning.
- 390 px (iframe): no sideways scroll.
- curl: JPEG and WebP uploads 201, mixed formats 422, no Origin 403; `/dev-media` serves the local
  objects with their content type.

### Click-throughs

- Step 4 (shop pages): done by you on desktop (2026-11-24). Not on a phone (staging checklist).
### Plan step 3 click-through, open if not done: in Chrome and Firefox (and Safari if you have one; that also answers whether Safari's canvas makes
WebP — a Safari upload shows "· JPEG" next to the size if it doesn't): several real photos at once, a
HEIC file, a non-image file, the 12-photo cap, move, remove, alt text, and a photo upload followed by a
form save on the same page.

## Last 10 commits on products-in-d1 (before this one)

- `964d62e` Slice 3 step 5: speed report (customer pages with photos all under 10 ms JS+GC; upload ~18-22 ms, admin); profile.mjs upload sends a 320x400 small rendition
- `d69c354` Slice 3 step 5 (scripts): perf seed photo rows (3 per product, 12 on perf-450..452, none on perf-011/012); profile.mjs measures the photo upload and product pages with 12/3/no photos
- `3d40b3e` Photo frame is white whenever a photo is shown (cards, product page, thumbnails, cart, admin); beige only for the no-photo placeholder
- `dad5f45` HANDOFF: slice 3 stop 2 (shop pages ready for click-through); thumbnail investigation, iPhone address, leave-page warning
- `1063efe` Slice 3 step 4: photos on the shop pages: cards (main photo, 400/900, first listing row eager), product page gallery (all photos, eager main, thumbnails swap it or link to the large rendition), cart line photo via /api/cart-lines, placeholder with the product type, og:image (absolute base only), whole photo in the 4:5 frame (contain)
- `f73a0fd` Admin product form: 'leave page?' warning while the form has unsaved changes (also before photo actions and links); never on the save itself or after a successful save; a refused save starts dirty
- `2b5b26a` HANDOFF: slice 3 stop 1 (admin Photos section ready for click-through)
- `39fbbbb` Slice 3 step 3: photo messages shown in the Photos section; 'Not an image file' for non-images; spacing in the drop text
- `0eb9781` Slice 3 step 3: admin Photos section (PhotoManager.astro, admin-photos.ts: browser resize to 400/900/1800, WebP 0.82 or JPEG 0.85 fallback, per-photo state and XHR progress, 12-photo cap, drop and pick), move/remove-with-confirmation/alt forms without JS, published-without-photos warning; placeholder moved out of ProductForm
- `f729504` Slice 3 step 2: upload endpoint POST /admin/products/{slug}/photos/ (checks by magic bytes, sizes, proportions, caps, EXIF), photo move/remove/alt actions on the edit page with purging, dev-only /dev-media route (local R2 simulation), photos path in check:admin-paths

## Slice 2 status: finished

All 10 steps of docs/slice-2-plan.md are done and committed (details under "Finished" below).

- **Clicked through in a browser by you:** steps 1–2 (admin in English, Origin check, orders at 50 per
  page), steps 3–6 (products list, search, filters, quick edit, archive demos, /admin/stock/ redirect)
  and steps 7–8 (create and edit form, sizes editor, errors, two-tab conflict, archived sizes, delete a
  draft, preview, View on site). Steps 9–10 changed no screens (speed measurements and docs).
- **Not clicked through:**
  - anything on Cloudflare: real Cloudflare Access, cache hits and tag purges (including after a save,
    a quick edit, publishing and "Archive all demo products"), workers.dev;
  - keyboard-only and screen-reader use of the new admin pages;
  - a real phone (only the 390 px iframe);
  - the footer social links on products-in-d1 after the merge (they were checked on main).

## Workers Paid is required

Workers Paid must be active before the admin runs on Cloudflare, staging included (DECISIONS,
2026-10-30). Free-plan Workers stop at 10 ms CPU per request; Paid allows 30 s by default. Local
measurements, production build under wrangler dev, JS+GC time, with 500 products, 1,000 sizes and 1,000
orders (docs/slice-2-report.md):

| Request | CPU | Over 10 ms? |
|---|---|---|
| Admin products list | 11–15 ms | yes |
| Admin product save | 12.6–15.9 ms | yes |
| Admin quick edit | 9–11 ms | sometimes |
| Admin edit and preview pages | 7–8 ms | no |
| Admin orders pages | 7–9 ms | no |
| Checkout submit, POST /api/orders | 14.4–15.2 ms first run, 9.0–10.6 ms rerun | yes, on the first run |
| Every other storefront page | under 10 ms | no |

- Checkout CPU stays the same with 0, 1,000 and 5,000 stored orders.
- Why the first checkout run was ~15 ms and the rerun ~10 ms isn't known. The real figure comes from
  staging (staging checklist, item 7).
- Slice 1 found that uncached storefront pages are at or near 10 ms on the Free plan too (DECISIONS,
  2026-10-29: the site launches on Workers Paid).

## Finished

- Slice 1, products in D1:
  - products and variants tables;
  - migration of existing orders and stock to variant ids;
  - storefront reads D1 without ever loading the whole catalog;
  - pagination at 24 per page;
  - /api/cart-lines for the cart and checkout;
  - Workers Cache headers and Cache-Tag purging;
  - npm run seed:dev.
- The click-through fixes in `ba22d8d`, each with a test.
- The report: docs/slice-1-report.md (CPU tables, Workers Cache answers, migration results).
- On both branches (2026-10-30):
  - Facebook and Instagram icon links in the footer's КОНТАКТ column. The URLs are in `src/config/site.ts`
    and the aria-labels in `bg.ts`.
  - The user's new home text: hero, sharpening section, trust lines, and the real email and phone in the
    footer. The strings are identical on both branches (checked by loading both bg.ts files).
- The Organization JSON-LD is not added: there is no site URL yet. See the 2026-10-30 entry in
  docs/DECISIONS.md.

- Slice 2, the admin product manager: plan in docs/slice-2-plan.md (approved 2026-10-30, all 10 steps done).
  - Steps 1–2, checked by the user in the browser:
    - the admin is in English;
    - the middleware rejects admin POST/PUT/PATCH/DELETE requests whose Origin isn't the site
      (`src/lib/admin-origin.ts`), in dev too;
    - orders show 50 per page, keeping the status filter; a bad `?page=` goes to page 1, and a page past
      the end goes to the last page.
  - Steps 3–6, checked by the user in the browser:
    - `src/lib/admin-input.ts`: euro prices to exact cents, product form and quick-edit validation;
    - `src/lib/admin-products.ts`: list and search, create, edit with the size diff, conflict and stock
      checks, quick edit, restore a size, delete a draft, archive demos;
    - `/admin/products/`: search (name, brand, slug, SKU), filters, 50 per page, quick edit per size,
      "Archive all demo products" with a confirmation;
    - `/admin/stock/` now redirects (301) to `/admin/products/`.
  - Steps 7–8, checked by the user in the browser:
    - `/admin/products/new/` and `/admin/products/{slug}/`: one form (`src/components/admin/ProductForm.astro`)
      with every product field, the sizes editor (`src/scripts/admin-variants.ts`: Add size, Move up/down;
      without JavaScript, spare rows and order numbers), errors per field with the typing kept, the
      two-tab conflict message, and the "an order changed the stock" message per size;
    - archived sizes are listed with Restore; a never-ordered draft can be deleted after a confirmation;
    - an empty "Photos — coming in slice 3" section;
    - `/admin/products/{slug}/preview/`: the storefront page for any status, with a yellow banner and
      add-to-cart off; `getProductPage(…, { anyStatus: true })`;
    - "Preview" and "View on site" links on the edit page; "View on site" only when customers can see it;
    - the product page body moved to `src/components/ProductView.astro`. The storefront HTML was compared
      before and after on 4 product pages: identical.
    - The slug "new" is reserved (it would collide with /admin/products/new/).
  - Step 9 done (docs/slice-2-report.md):
    - orders pages are now 7–9 ms JS+GC: the dates no longer use Intl time zones;
    - edit and preview are 7–8 ms; quick edit 9–11 ms;
    - **over the ~10 ms target:** the products list at 11–15 ms, and the product save at 12.6–15.9 ms.
  - The admin overage was accepted by the user (DECISIONS, 2026-10-30): Workers Paid must be active
    before the admin runs on Cloudflare, including staging.
  - Storefront measured with the same data (docs/slice-2-report.md): every page is under 10 ms. The
    checkout submit, POST /api/orders, measured 14.4–15.2 ms at first and 9.0–10.6 ms on the rerun. It is
    flat with the number of stored orders (0, 1,000 and 5,000 orders measured). Accepted under Workers
    Paid (DECISIONS, 2026-10-30); real checkout CPU is to be measured on Cloudflare.
  - Step 10: docs (CLAUDE.md admin lines, DECISIONS, report, plan status, this file). `npm run
    unseed:orders` removed the 120 test orders; the local database has its 4 own orders and no perf data
    (that only ever lived in throwaway databases).

## In progress

- Slice 4 (docs/slice-4-plan.md, approved 2026-11-26, decisions in DECISIONS 2026-11-26).
  - Items 2 + 3 (admin photos) built and clicked through (work item 1 above).
  - Next: item 1 (zoom; 2,400 px rendition first), then item 4.

## Tested in a browser (astro dev, local database from seed:dev)

- Size picker, a cart with two sizes of one knife, checkout, and a cancelled order returning its stock.
- Cart: a quantity above stock, "Коригирай количката" with a sold-out line, a line that is no longer
  available, and a failed /api/cart-lines (blocked in the page).
- Checkout: bank transfer, delivery to an address, an order with an email (payload logged, not sent),
  and all six validation errors.
- The admin stock form, including invalid and empty values.
- A category page; the other-models and related sections; pagination with 52 products.
- 404 pages.
- Phone width (390 px, in an iframe) for home, listing, category, product, cart, checkout, thank-you,
  admin and 404.
- Footer social links, on main before the home-text commit:
  - desktop and 390 px: 44×44 targets, cream icons, yellow on hover;
  - keyboard: Tab order Поверителност → Facebook → Instagram, yellow icon and outline on focus.
  - Not rechecked in a browser on products-in-d1 after the merge.
- Admin orders in English with 124 local orders (120 from seed:orders):
  - page 2 shows 51–100 with the pager;
  - saving a test order's status on page 2 returns to page 2 at that order, with "Saved.";
  - `?page=abc`, `?page=99` and a filtered page past the end redirect.
  - A cross-site POST and a POST without Origin get 403 (checked with curl).
- Un-cancelling a real order (KT-00004, local), through the admin form:
  - stock 5/1 while Confirmed, 6/2 after cancelling, and 5/1 after moving it back to Confirmed;
  - with one size set to 0 by hand, moving it back to Confirmed was refused ("not enough stock") and
    nothing changed.
  - Covered by `test/stock.test.ts`: "reserves again when a cancelled order is reopened" and "refuses to
    reopen a cancelled order if its stock was sold meanwhile".
  - The local data was restored afterwards.
- Products list (step 6), desktop and 390 px (no sideways scroll):
  - quick edit save ("1 299,90" → 129 990 cents), the dot-thousands error, and the "an order changed the
    stock" refusal (nothing saved);
  - search "takamura" finds "Петти Такамура R2" through the slug;
  - archive demos: link, confirmation, "Archived 1 demo product.", tried on a local product temporarily
    marked as a demo and then restored;
  - `/admin/stock/` returns 301 to `/admin/products/`.
- Create and edit (steps 7–8), on two test products that were deleted afterwards:
  - new product with 3 sizes through Add size, Move up/down, saved as Draft: slug from the name, prices
    99,90 / 1 129,50 / 149 stored as entered;
  - the draft: 404 on /produkti/{slug}/, absent from /produkti/, the category and home; the preview shows
    the yellow "draft, not visible to customers" banner, the size picker changes the price, and
    add-to-cart stays off;
  - published: on /produkti/ and the category, product page at the right prices and stock (210 мм at 0
    disabled), /api/stock has the counts, and add-to-cart works (the cart was restored afterwards);
  - errors: empty name, `1.299`, a duplicate size value: summary at the top gets focus, errors per field,
    typing kept;
  - two-tab conflict: refused with the message and a Reload link; the other tab's save kept;
  - remove a size with no orders: deleted. Remove a size with orders (local "Петти Такамура R2" 170 мм):
    archived, gone from the shop, then restored;
  - delete a draft: confirmation, then "Deleted the draft …"; no product, size or stock rows left;
  - 390 px: new, edit and preview pages with no sideways scroll.

- Checks before step 9 (2026-10-30):
  - check-hidden still catches problems: with `hidden` removed from the added-to-cart message the build
    failed ("not hidden: <p class=\"pdp__added\" data-added role=\"status\">"); with the data-max element
    gone it failed ("no element with data-max"); restored, it passes.
  - A product URL that 404s (a draft or a missing product) sends `Cache-Control: no-store` and no Cache-Tag
    (cacheControlFor: anything but 200 is no-store; test "never caches … errors" in test/cache.test.ts). So
    no 404 can be stored, and publishing purges home, listing and the category through productPurgeTags.

- Admin path spellings (2026-10-30), production build under wrangler dev with dummy non-empty
  `ACCESS_TEAM_DOMAIN`/`ACCESS_AUD` (Access check on), paths sent unnormalised. All pass, no redirects, no
  code change needed. Now a regression check: `npm run build && npm run check:admin-paths`
  (`scripts/check-admin-paths.mjs`; not part of `npm test`, because it needs the build and a wrangler
  server).

  | Path | Status | Cache-Control |
  |---|---|---|
  | `/admin/`, `/admin` | 403 | private, no-store |
  | `/ADMIN/`, `/Admin/products/` | 404 | no-store |
  | `/%61dmin/`, `/%61dmin/products/` | 403 | private, no-store |
  | `/admin%2Fproducts/` | 404 | no-store |
  | `//admin/`, `/./admin/`, `/admin/products/../`, `/x/../admin/` | 403 | private, no-store |

  The runtime decodes `%61` and resolves `.`/`..` before the middleware sees the path, so those reach the
  Access check. Upper-case paths and an encoded slash match no route.

  The check was shown to fail: with the middleware's prefix changed to `/admim/` (built, never committed),
  7 of the 11 paths returned the admin page (200, `no-store`) and the script exited 1. After restoring the
  file, it passed again. The script applies the migrations to its throwaway database first, so a leak shows
  as a 200 and not as a database error.

- `setStock()` moved from `src/lib/orders.ts` to `test/d1.ts`, the shared test helper. No app code called
  it; the three tests that use it to set up stock are unchanged.

## Not tested in a browser

- Anything on Cloudflare: cache hits, tag purges, workers.dev, the custom domain, real Cloudflare Access.
- Real email sending through Resend.
- Keyboard-only use (except the footer social links) and screen readers.
- Real phones (only the 390 px iframe).
- The `/api/cart-lines` failure on first page load. Only a failure after the page had loaded was tested.

## Test and build results (2026-11-25, products-in-d1, after the staging values)

- `npx astro check`: 0 errors, 0 warnings, 1 hint (unused variable in scripts/profile.mjs, old);
- `npm test`: 28 files, 339 tests, all passing (2026-12-24, work item 1);
- `npm run build`: completes, check-hidden passes; `CLOUDFLARE_ENV=staging npm run build` and `wrangler deploy --dry-run` show the staging bindings and route.
- `check:admin-paths`: all 14 spellings 403 (private, no-store) or 404, including the photo endpoint.

## Open before launch (2026-11-25)

Staging follow-ups: **all done (2026-11-25).**
1. Plain HTTP: you turned on **Always Use HTTPS** for karniktochi.com (and minimum TLS 1.2). HSTS: decide at
   launch.
2. Photo removal: you checked R2: `products/demo-1/` holds exactly 3 objects, all `9e31149e91ecaaae-*`, so
   removing a photo deletes its files.
3. Email: you confirmed (staging checklist done). Both test orders cancelled by you; no email arrived after
   cancelling: **status changes don't email the customer** (as built; only the new-order emails exist).
4. Phone check: ok (you).
5. `/favicon.ico`: static file (`6fa2416`; 48/32/16 px from favicon-192.png). Served from assets
   (`image/vnd.microsoft.icon`, 15,086 bytes, same bytes as `public/favicon.ico`); `wrangler tail` showed no
   Worker invocation for it.
6. `/robots.txt`: our own, prerendered static file (`src/pages/robots.txt.ts`, text from `robotsTxt()` in
   `src/lib/robots.ts`). Without LAUNCH=1: `User-agent: *` / `Disallow: /`. With LAUNCH=1: everything
   allowed except `/admin/`, `/kolichka/`, `/porachka/`, `/api/`; a `Sitemap:` line only when a sitemap URL
   is passed (none exists yet). Unit tests for both; `npm run build` (check-hidden.mjs) also fails if the
   built file doesn't match the build's LAUNCH (checked both ways). On staging: 200, 26 bytes, exactly
   ours, no Worker invocation.
   **Cloudflare's managed robots.txt (AI Crawl Control) must not override ours.** Before our file existed,
   staging served Cloudflare's 1,248-byte content-signals preamble (comments only, no rules), so the zone
   setting is on. Now that we serve a robots.txt, Cloudflare doesn't add anything (checked on staging
   2026-11-25). Recheck `curl https://karniktochi.com/robots.txt` after launch and after any change to AI
   Crawl Control; if the preamble or AI-bot rules appear, turn off the managed robots.txt there.

Launch (production):
7. Production bucket `karniktochi-media` with custom domain media.karniktochi.com (no production deploy
   before it exists).
8. Production database: reset (all tables dropped, migrations 0001–0003 applied fresh) instead of migrated;
   decide when, relative to the first production deploy of this branch (DECISIONS 2026-10-29).
9. Access application for karniktochi.com/admin; its AUD and the team domain into the top-level `vars`
   (now empty, so the production admin would answer 403 to everyone).
10. Resend: domain Verified; a production key (sending only, karniktochi.com) set as `RESEND_API_KEY` on the
    Worker `karniktochi`, same method as staging.
11. Real products and photos in the admin; demo products are left out by the `LAUNCH=1` build.
12. The 2 `[bracketed]` placeholders in src/i18n/bg.ts (how you choose products; care note).
13. Legal pages (not built; README: "Legal pages are not yet").
14. Astro `site` and the Organization JSON-LD, now that karniktochi.com exists (DECISIONS 2026-10-30).
15. Launch checklist (above and CLAUDE.md): delete `public/_headers`, build with `LAUNCH=1`, deploy; attach
    karniktochi.com; then `workers_dev: false`.

## Open decisions for you

1. **Staging:** your "go" for "Staging setup" A–D above.
2. **Remote database reset:** when to reset it relative to the first deploy of products-in-d1
   (DECISIONS, 2026-10-29).
3. The reasons marked "not recorded" in docs/DECISIONS.md.

## To do

- After the final merge, normalize the quote style in src/i18n/bg.ts on both branches in one
  formatting-only commit. (main uses single quotes, products-in-d1 double quotes; the string values of
  the 2026-10-30 home-text commit are identical on both.)

## Open questions

- **Open before staging:**
  1. **Staging database and bucket: created by you, configured; migrations 0001–0003 applied** (2026-11-25). The production database `karniktochi` is not reset for staging, because the live Worker still
     runs main, which expects the old schema.
  2. **Workers Paid:** on (2026-11-25).
  3. **Production photos:** no production deploy before `media.karniktochi.com` exists (bucket
     `karniktochi-media` with that custom domain).
  4. **Checkout CPU:** why the first local measurement was ~15 ms and the rerun ~10 ms is not proven.
     Staging gives the real figure (checklist item 7).
  5. Small items, none blocking:
     - an order whose size has no stock row can be reopened without taking stock (Known bugs);
     - Cyrillic search case folding (Known bugs);
     - footer social links not rechecked in a browser on this branch; the 4 px sideways scroll at 390 px
       on main;
     - keyboard-only and screen-reader checks of the new admin pages;
     - the reasons marked "not recorded" in docs/DECISIONS.md.

- **Staging checklist** (things only Cloudflare can show), in order:
  1. Workers Paid must be active before the admin runs on Cloudflare, including staging (DECISIONS,
     2026-10-30).
  2. Apply migrations 0001–0003 to the staging database ("Staging setup" above; database, bucket and
     `env.staging` are done). Never apply them to `karniktochi`, the production database. Then deploy products-in-d1
     by hand with wrangler to that environment, never from main.
  3. `X-Robots-Tag: noindex, nofollow` present on the staging address.
  4. Cloudflare Access on /admin: without a login you get the Access page; with one, the middleware
     accepts the JWT; a cross-site admin POST still gets 403.
  5. Workers Cache: a second request to home, listing, category and a product page is a cache hit; after
     a product save, a quick edit, publishing a draft and "Archive all demo products", the affected pages
     show the change on the next request (tag purges and purgeEverything).
  6. Real email through Resend: a test order sends the customer and shop emails.
  7. Measure real checkout CPU on Cloudflare (POST /api/orders), plus the admin products list and product
     save, from Workers Logs or the dashboard, and compare with docs/slice-2-report.md.
  8. A real phone: product page, cart, checkout and the admin products list.
  9. Photos: upload a photo in the staging admin; it appears in the admin and on the shop page from the
     media-staging.karniktochi.com; removing it deletes its three files from the bucket.
  10. Upload a photo taken on an iPhone from Safari in the admin; confirm it shows "· JPEG" (or WebP if Safari
      can encode it), that EXIF/GPS is stripped, and that it appears on the shop page. Check the shop pages
      on a real phone. (User, 2026-11-24.)
  11. Photo upload CPU on Cloudflare (local: 18–22 ms, docs/slice-3-report.md) and the customer pages with
      photos, from Workers Logs.

- Remote database: decided, not to be migrated. At launch it is reset (all tables dropped, all migrations
  applied fresh); see the 2026-10-29 reset entry in docs/DECISIONS.md. Open: when to do the reset relative to
  the first deploy of this branch.
- The reasons marked "not recorded" in docs/DECISIONS.md.
- Deploys: resolved on 2026-10-30. There are no Git-connected builds; see the DECISIONS entry of that
  date. What was found and done:
  - The live site is the Worker `karniktochi`, at https://karniktochi.kalekcho.workers.dev. It is
    deployed by hand with wrangler (last on 2026-10-29 at 13:56 UTC, from `fa78e84`) and bound to the
    one D1 database, `karniktochi`.
  - `karniktochi-bg` was the "Hello world" starter Worker that Workers Builds was connected to. Its
    production build for `fa78e84` failed, and its branch builds uploaded nothing.
  - Before deleting `karniktochi-bg`, I checked read-only that it had no bindings, routes, custom domain
    or cron triggers. I then deleted it with `wrangler delete --name karniktochi-bg` on 2026-10-30.
    `karniktochi` was untouched and still serves.
  - After the deletion, a push of products-in-d1 (`cae39df`) got no Workers Builds check on GitHub.
  - The `fa78e84` build log was never read; it was probably deleted with the Worker.
  - The Cloudflare GitHub app may still be installed on the repo. It is harmless without a connected
    Worker; remove it in GitHub settings if you want.
  - Deploy policy decided: production only from products-in-d1 after slice 3; staging is allowed
    (DECISIONS, 2026-10-30).
  - Still open: if a preview environment is ever added, give it its own D1 database first. There is only
    one database today.
- The Organization JSON-LD and Astro `site` wait for karniktochi.com.

## Known bugs and limits

- main (live): the admin orders list fails with more than 100 orders. Fixed on this branch only (`0aed0fd`).
  It is not backported, because main has no real users (DECISIONS, 2026-10-30).
- The 120 local test orders were removed with `npm run unseed:orders` at the step 10 stop; `npm run
  seed:orders` brings them back if needed.
- Moving an order whose size has no stock row back to an active status succeeds without taking any stock.
  Seen locally on order 2, whose size `demo-2` was deleted by `seed:dev`. In production this can't happen
  once slice 2 is in, because sizes with orders are archived, never deleted. Not fixed: outside the plan.
- Admin search ignores case for Latin letters, and for Cyrillic only when typed all lower case, all upper
  case or with words capitalised (SQLite's LIKE has no Cyrillic case folding). Latin search also matches
  the slug.
- Local product `belachka-misono-80-mm`: its updated_at changed during the archive-demos check (its status
  and demo flag were restored).
- /api/stock returns every public variant (about 12 KB at 1,000 variants).
- Purging can't be checked locally: local dev has no Workers Cache and no purge().
- Chrome may show a page's old copy once after an edit (stale-while-revalidate in the browser cache).
- R2 and MEDIA_BASE_URL are configured in `wrangler.jsonc`, but neither bucket exists on Cloudflare, so a
  deploy fails (intended until staging/production are set up).
- iOS Safari ignores the admin's "leave page?" warning (`beforeunload`).
- Orphaned R2 objects: if an R2 delete fails after the D1 row is gone, the files stay (logged). No
  cleanup tool.
- main: at 390 px the home page scrolls about 4 px sideways, with or without the social links. It is
  probably the workshop postmark, which products-in-d1 clips (`.band-purple { overflow-x: clip; }`). Not
  checked on products-in-d1.

## New on this branch (names only)

- Commands: `npm run seed:dev`, `npm run seed:orders`, `npm run unseed:orders` (local database only),
  `npm run check:admin-paths` (after a build)
- Scripts: `scripts/seed-perf.mjs` (SQL for a throwaway local performance database, with photo rows),
  `scripts/profile.mjs` (CPU profiles of the admin or storefront requests under wrangler dev, including the
  photo upload)
- Config: `env.staging` in wrangler.jsonc (Worker `karniktochi-staging`); `CLOUDFLARE_ENV=staging` selects it
  at build time
- Config key: `cache.enabled` in wrangler.jsonc
- Migrations: `migrations/0002_products.sql`; `migrations/0003_product_photos.sql` (applied locally only)
- Environment variables: `MEDIA_BASE_URL`. Binding: R2 `MEDIA` → `karniktochi-media` (bucket not created).
- Endpoint: `POST /admin/products/{slug}/photos/`; dev only: `GET /dev-media/{key}`.
- Endpoint: `GET /api/cart-lines`
- Admin pages: `/admin/products/` (list, quick edit, archive demos), `/admin/products/new/`,
  `/admin/products/{slug}/` (edit), `/admin/products/{slug}/preview/`; `/admin/stock/` is now a 301 redirect.
- .gitignore: `backup*.sql`
- From main: `src/config/site.ts` (social URLs); .gitignore `node_modules` without the trailing slash.
