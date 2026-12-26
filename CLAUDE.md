# karniktochi.com

Online store for Japanese kitchen knives.

See also @AGENTS.md (dev server usage and Astro docs links).

## Stack

- **Astro** (TypeScript, `astro/tsconfigs/strict`) deployed to **Cloudflare Workers** via `@astrojs/cloudflare`. Worker config lives in `wrangler.jsonc`.
- **Products** live in **D1** (`products` and `variants` tables, `migrations/0002_products.sql`; SQL in `src/lib/catalog.ts`). Each product has one option dimension and one or more variants; stock, cart lines and order items are keyed by variant id. They are managed in /admin, not in repo files.
- **No payment processor.** Bulgaria only. Cash on delivery (default) or bank transfer (switched by `ENABLE_BANK_TRANSFER` in `wrangler.jsonc`). An order is accepted when it is placed; every order is still phoned before shipping, to arrange delivery (admin status "To call" → "Called").
- **Prices are in EUR.** Store amounts as integer cents; format for display only (`formatPrice()`).
- **Menu groups and search**: `src/lib/collections.ts` groups knives by the product's Type (by type, by use, sets, new, best-selling) at /kategoriya/{group}/; brands at /marka/{brand}/ come from the products; search is /tarsene/ (`src/lib/search.ts`).
- **Knife quiz**: `src/lib/quiz.ts` (fixed rules), beside the duck on the home page and at /izberi-nozh/.
- **Supplier check**: `src/worker.ts` is the Worker's entry; its cron triggers run `src/lib/supplier.ts`, which reads the gamaelit.bg and nojovete.bg pages in `supplier_links` every 12 hours (failures are emailed to the shop, `src/lib/supplier-alerts.ts`; nojovete.bg: availability only, one page per 10 seconds). Results in /admin/supplier/.
- **Cart** is client-side (`src/scripts/cart.ts`, localStorage). The server recomputes all prices from D1.
- **Orders** live in **Cloudflare D1** (binding `DB`, schema in `migrations/`). `src/lib/orders.ts` holds the SQL; `createOrder()` in `src/lib/checkout.ts` is the single entry point for placing an order (rate limit `ORDER_LIMIT`; a captcha would go there).
- **Stock**: the D1 `stock` table holds the live count per variant. Orders reserve stock; `cancelled`/`refused` release it. The CHECK constraints make overselling and stale status changes roll back.
- **Emails** go through Resend (`src/lib/email.ts`, secret `RESEND_API_KEY`).
- **/admin** is behind Cloudflare Access; `src/middleware.ts` also verifies the Access JWT (skipped in `astro dev`) and refuses non-GET admin requests from another origin (`src/lib/admin-origin.ts`). The admin is in English; everything customers see is Bulgarian. Product SQL for the admin is in `src/lib/admin-products.ts`, form parsing in `src/lib/admin-input.ts`.
- **Online withdrawal** (чл. 52а ЗЗП): /otkaz/, `src/lib/withdrawal.ts`, D1 table `withdrawals`, admin at /admin/withdrawals/. The confirm button is the law's wording,
  the link the owner's; both locked; never refuse a statement for its order number or date.
- **Site texts**: the originals are in `src/i18n/bg.ts` and `src/i18n/legal.ts`; the owner changes them in /admin/texts/, saved in the D1 table `texts` (`src/lib/texts.ts`). Pages read `Astro.locals.bg` (set in `src/middleware.ts`), never `bg.ts` directly. A saved text wins over a later change in the files.
- **Product photos** live in **R2** (binding `MEDIA`; SQL and keys in `src/lib/photos.ts`, table `product_photos` in `migrations/0003_product_photos.sql`). The admin's browser resizes each photo to 400/900/1800 px WebP, plus 2400 px (only for the fullscreen zoom) from photos of at least 2100 px (JPEG where the canvas can't make WebP) and uploads it to `POST /admin/products/{slug}/photos/` (`src/lib/photo-upload.ts`). Customers load photos from `MEDIA_BASE_URL`, never through the Worker; `astro dev` serves the local bucket at `/dev-media` instead (`src/lib/media-base.ts`). Plan and decisions: docs/slice-3-plan.md.
- **Staging** is a separate Worker, `karniktochi-staging`, at https://staging.karniktochi.com (photos from https://media-staging.karniktochi.com), with its own D1 database and R2 bucket (`env.staging` in `wrangler.jsonc`). Deploy it only with `bash scripts/deploy-staging.sh` (all checks, staging build, refuses anything else); a bare `npx wrangler deploy` after an ordinary build goes to production.
- **Admin CPU**: admin requests and the checkout submit may exceed 10 ms CPU, so Workers Paid must be active before the admin runs on Cloudflare (docs/DECISIONS.md, 2026-10-30).

## Commands

- `npm run dev`: local dev server
- `npm run build`: production build into `dist/`
- `npm run preview`: preview the built Worker locally
- `npm test`: unit tests (vitest; stock tests run against an in-memory D1 via Miniflare)
- `npx astro check`: type check
- `npm run generate-types`: regenerate `worker-configuration.d.ts` from `wrangler.jsonc`
- `npx wrangler d1 migrations apply karniktochi --local` (or `--remote`): apply D1 migrations (staging: `npx wrangler d1 migrations apply karniktochi-staging --env staging --remote`)
- `node scripts/seed-perf.mjs` and `node scripts/profile.mjs admin|storefront`: speed measurement on a throwaway local database (docs/slice-3-report.md)
- `node scripts/reset-db.mjs staging`: empty the staging database and apply all migrations (refuses if texts were edited there, unless `--delete-texts`). `production` is only for the user, at launch; never run it
- Local secrets and var overrides go in `.dev.vars` (gitignored; see `.dev.vars.example`)

Deploying: finished changes that pass all checks may be deployed to **staging** without asking (the user's standing permission,
2026-12-25), including new migrations on the staging database. Never deploy to **production** (Worker `karniktochi`, its database or
bucket) unless the user explicitly asks for that deploy.

## Working rules

- Commit after each working step: once a change builds and runs, commit it before starting the next one.
- Read docs/DECISIONS.md at the start of every session.
- Update docs/HANDOFF.md at the end of every task.

## Launch checklist

The steps, in order, and who does each one: **docs/LAUNCH.md** (the only launch checklist). In short: the site is hidden
from search engines in three places: `public/_headers` (`X-Robots-Tag` on static assets), the Worker (`X-Robots-Tag` on
every response it sends, `src/lib/robots.ts`) and the `<meta name="robots">` tag (`src/layouts/Layout.astro`). The last two
go away only in a build with `LAUNCH=1`, which also hides the demo products; the `X-Robots-Tag` line of `public/_headers` has to be removed (keep its other lines). The top
level of `wrangler.jsonc` is production: its next deploy attaches karniktochi.com. `workers_dev` goes to `false` last.
Legal pages are drafts until marked final in /admin/texts/.
