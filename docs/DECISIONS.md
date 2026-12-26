# Decisions

Append-only. One entry per decision: date, decision, reason. To change a decision, add a new entry that
replaces it; don't edit old ones. No secrets, customer data or database output here.

Entries dated 2026-10-29 were recorded together that day; some were made earlier.

---

**2026-10-29: Stack is Astro on Cloudflare Workers, with D1 for data and R2 for files.**
Reason: not recorded. (Astro and D1 are in use; R2 is not configured yet.)

**2026-10-29: The storefront is in Bulgarian; the admin is in English.**
Reason: the shop sells only in Bulgaria, to Bulgarian customers. The reason for an English admin was not
recorded. (The current admin pages are still in Bulgarian.)

**2026-10-29: Cash on delivery is the default payment. Every order is confirmed by a phone call before it
ships. Bank transfer is optional, switched on with ENABLE_BANK_TRANSFER.**
Reason: there is no payment processor (see CLAUDE.md); the confirmation call is the check on each order.

**2026-10-29: Products live in D1. Each product has one option dimension (for example length) and one or
more variants; a product without choices has a single default variant.**
Reason: not recorded. (Inferred, to confirm: products can then be managed in the admin without editing
files and redeploying, and one dimension covers knife sizes while keeping stock, cart and orders keyed by a
single variant id.)

**2026-10-29: Product photos are stored in R2 and served from MEDIA_BASE_URL, never through the Worker in
production.**
Reason: not recorded. (Inferred, to confirm: images served outside the Worker don't add to the per-request
CPU and request counts measured in docs/slice-1-report.md.)

**2026-10-29: Workers Cache replaces the hand-written Cache API page cache.**
Reason: on a cache hit the Worker doesn't run, so it uses no CPU. It works on workers.dev, and Cloudflare
recommends it over the Cache API for new Workers (docs/slice-1-report.md, section 2).

**2026-10-29: The site launches on the paid Workers plan.**
Reason: on the Free plan, uncached pages are at or above the 10 ms CPU limit. With Workers Cache on, static
asset requests also count against the 100,000-requests-a-day limit (docs/slice-1-report.md, sections 1 and 2).

**2026-10-29: No deploy until the admin product manager works.**
Reason: not recorded.
*Superseded on 2026-10-30 by the production/staging deploy entry below.*

**2026-10-29: Prices are stored as integer euro cents and formatted only for display.**
Reason: whole-number cents avoid rounding errors in totals (see CLAUDE.md: formatPrice()).

**2026-10-29: Shipping is not charged by the shop. The customer pays the courier (Econt or Speedy) at their current rates on delivery; order totals exclude shipping.**
Reason: no shipping logic or shipping column is needed, and the courier's price is the real price.

**2026-10-29: The remote D1 database holds only dummy data. At launch it is reset (all tables dropped, all migrations applied fresh) instead of migrated.**
Reason: no real orders exist, so a reset removes the risk of migrating live data and starts order numbers clean. Database backups are never kept inside the repo (backup*.sql is gitignored).

**2026-10-30: Add Organization JSON-LD and set `site` once karniktochi.com is bought.**
Reason: no site URL is configured yet (no `site` in astro.config.mjs), and the JSON-LD needs the real URL.

**2026-10-30: No Git-connected builds. karniktochi-bg (unused starter Worker connected to Workers Builds) was deleted. Deploys are manual with wrangler; pushing to GitHub is only a backup. listOrders fix is not backported to main because main has no real users.**
Reason: Workers Builds was connected to an unused "Hello world" starter Worker and never deployed the site; the
live Worker (`karniktochi`) has always been deployed by hand with wrangler. main has no real users, so its
orders-list bug doesn't matter there.

**2026-10-30: Production deploys happen only from products-in-d1, after slice 3 (photos). Staging deploys are allowed for anything that cannot be tested locally.**
Replaces the 2026-10-29 entry "No deploy until the admin product manager works". Reason: not recorded.

**2026-10-30: Slice 2 choices (see docs/slice-2-plan.md).**
- The only bulk action is "Archive all demo products".
- A draft that was never ordered can be deleted, after a confirmation. Everything else is archived.
- A size's URL key (`?v=`) is set when the size is created and never changes, even if the size is renamed.
- Prices are typed in euros with at most 2 decimals, a dot or comma as the decimal mark, and spaces as
  thousands separators (1 299,90). Dots as thousands separators (1.299,90 or 1.299) are rejected with a
  message showing the correct format.
- Sizes are reordered with up/down buttons.
- The demo flag is shown as a read-only badge in the admin, not editable.
- Slice 2 speed measurements go in docs/slice-2-report.md.
Reason: the user's answers to the plan's open decisions.

**2026-10-30: Admin requests may exceed 10 ms CPU (measured up to ~16 ms locally). The admin is single-user and runs only on Workers Paid (default 30 s CPU limit). Therefore Workers Paid must be active before the admin runs on Cloudflare, including staging.**
Reason: as stated. Measurements in docs/slice-2-report.md (the products list at 11–15 ms and the product save at 12.6–15.9 ms JS+GC, with 500 products, 1,000 sizes and 1,000 orders).

**2026-10-30: Checkout submit (POST /api/orders) ~15 ms CPU locally, flat with order count, accepted under Workers Paid.**
Reason: the user accepted it after a check that its CPU doesn't grow with the orders already stored. It was flat at 0, 1,000 and 5,000 orders (9.0–10.6 ms JS+GC on that rerun; the first measurement was 14.4–15.2 ms). Real checkout CPU is to be measured on Cloudflare during staging. Details in docs/slice-2-report.md.

**2026-10-30: Staging uses its own D1 database (karniktochi-staging). The production database is not reset for staging, because the live Worker still runs main, which expects the old schema.**
Reason: as stated. The database is not created yet.

**2026-10-30 (recorded 2026-11-24): Slice 3 photo choices (see docs/slice-3-plan.md, "Decisions").**
- Safari/WebP: checked in a real Safari. If canvas can't encode WebP, no encoder library: the browser falls
  back to JPEG (same three sizes, quality 0.85, re-encoded so EXIF/GPS is dropped). The server accepts WebP
  or JPEG, checked by magic bytes.
- Staging photos use their own bucket, `karniktochi-media-staging` (not created yet).
- No production deploy until `media.karniktochi.com` exists.
- Framing: the whole photo inside the 4:5 frame on a light background, no cropping, on cards, the product
  page and the cart.
- Numbers: 400 / 900 / 1,800 px, WebP quality 0.82, 12 photos per product, file limits 200 KB / 600 KB /
  1.5 MB and 3 MB per upload, photos under 400 px refused.
- The early photo work (`86b371d`) is kept. Local dev uses only wrangler's local R2 simulation.
Reason: the user's answers to the plan's decisions.

**2026-11-24: Workers Paid is turned on right before staging, after slice 3 is built.**
Reason: the user's choice.

**2026-11-24: The photo frame is white whenever a photo is shown (cards, product page, thumbnails, cart, admin preview). The beige frame (`--photo`) stays only for the no-photo placeholder.**
Reason: the user's click-through of slice 3 step 4. Photos shot on white showed beige bands in the beige frame.

**2026-11-25: Staging runs on subdomains of karniktochi.com: the site at staging.karniktochi.com (custom domain on the Worker `karniktochi-staging`, no workers.dev address) and photos at media-staging.karniktochi.com (custom domain on bucket `karniktochi-media-staging`). r2.dev is not used, on staging or production. Production will be karniktochi.com and media.karniktochi.com.**
Replaces the r2.dev `MEDIA_BASE_URL` for staging in docs/slice-3-plan.md and the 2026-10-30/2026-11-24 staging setup. Reason: the user's choice once karniktochi.com moved to Cloudflare (2026-11-25). (Noted: r2.dev addresses are rate-limited and uncached; Access protects the staging admin only on staging.karniktochi.com, so the workers.dev address is off.)

**2026-11-25: Resend sends from the domain karniktochi.com in the EU region.**
Reason: the user's choice when adding the domain in Resend (2026-11-25). Why EU: not recorded.

**2026-11-25: The sender address is orders@karniktochi.com (replaces porachki@karniktochi.com), on staging and production. Customer emails have no Reply-To, so a customer's reply goes to orders@. Shop notifications go to team@karniktochi.com (Reply-To: the customer).**
Reason: the user's choice (2026-11-25).

**2026-11-25: Receiving mail is handled by Cloudflare Email Routing: orders@ and team@karniktochi.com forward to the user's mailbox. Resend only sends (its inbox was deleted).**
Reason: the user's choice (2026-11-25).

**2026-11-26: Slice 4 choices (see docs/slice-4-plan.md, "Decisions needed").**
- A 2,400 px zoom rendition is made only for photos at least 2,100 px on the long side (at min(long side,
  2,400)). Limits: 2.5 MB for that file, 5 MB per upload request. Only the fullscreen view may load it;
  every srcset on normal pages (cards, product page, thumbnails, cart, og:image) stays capped at 1,800,
  checked by a test. Photos uploaded before keep 400/900/1,800.
- Customers are told the order is received and accepted when they place it. The phone call stays, and is
  described to them as arranging delivery ("за да уточним доставката"). Thank-you page, customer email and
  the three checkout hints use the texts in the plan; the thank-you email line is "Ще получите имейл с
  подробностите на {email}." Status changes never email the customer (covered by a test).
  Refines the 2026-10-29 entry: every order is still phoned before it ships, but the call no longer
  decides whether the order is accepted.
- Admin "to call" list: option A. Status `new` is shown as "To call", `confirmed` as "Called"; the menu shows
  the count to call; phone numbers are tap-to-call links. Stored values unchanged, no migration.
- A photo removed in the admin is hidden at once with Undo for 10 seconds; the real delete (D1 first, then
  R2 best-effort) is sent when the timer ends, when the page is left (pagehide), or before any other photo
  change. Switching tabs or apps doesn't send it early.
- Desktop hover zoom is drawn inside the photo frame. No third-party library (PhotoSwipe 5 is the fallback
  if the phone gestures turn out poor).
Reason: the user's answers to the plan's decisions (2026-11-26).

**2026-12-25: Choices Claude made alone during the autonomous launch run.** Each can be changed.
- Zoom file over its 2.5 MB cap: the photo is uploaded without it instead of being refused. Reason: the photo is complete
  without it.
- Without JavaScript the main photo links to its 1,800 px file, not the largest one. Reason: only the fullscreen view may
  load the 2,400 px file (2026-11-26).
- Fullscreen zoom goes to the file's full detail, but always at least 2.5×. Reason: on a phone the full detail alone would
  allow only about 1.6×, hardly a zoom.
- `site` is https://karniktochi.com, and https://staging.karniktochi.com for a staging build. Reason: staging must never
  name production addresses.
- The sitemap lists the home page, the listing, the categories, every visible product and reviewed legal pages; it is
  cached and purged like the listing.
- An order whose size has no stock row can't be reopened ("not enough stock"). Reason: reopening it would promise a knife
  without reserving one.
- Admin search needs every word to match, in any order and case.
- Cart details are asked for a second time when the first request fails.
- Legal pages: /dostavka/, /vrashtane/, /obshti-usloviya/, /poveritelnost/. While a page is a draft it has the banner,
  noindex (even after launch), and no place in the sitemap. No cookie notice: the site sets no non-essential cookies.
- The LAUNCH=1 build warns about drafts and unfilled placeholders but doesn't fail. Reason: whether to launch is the
  user's decision.
- Production is the top level of `wrangler.jsonc`, with the karniktochi.com domain in it. The runbook makes the first production
  deploy still hidden (no LAUNCH=1), so products can be entered in the real admin before the shop is public.
- `scripts/reset-db.mjs production` works only for a person typing in a terminal, after a backup. Reason: it deletes everything.

**2026-12-25: Choices made alone while fixing the three reviews' findings.** Each can be changed.
- At most 20 pieces in one order, all products together (`MAX_ORDER_PIECES`), and at most 5 order attempts a minute per visitor
  address (`ORDER_LIMIT`). Reason: before, one fake request could reserve the whole shop's stock. If the limit itself fails, orders go through.
- No captcha yet. Reason: it needs a Turnstile key from the dashboard (LAUNCH.md step 7).
- One customer address gets at most 3 order emails in 24 hours; further orders are saved and the shop is told, only the customer's
  copy is left out. Names that aren't plainly names and delivery details with web addresses are left out of the customer's email.
  Reason: otherwise strangers could send adverts from our address.
- A checkout carries a random key. The same checkout sent again returns the order already placed, with a note if something was
  changed in between. Reason: a lost answer must never mean two orders.
- If a price changed while the checkout was open, the order is refused and the new total shown. Reason: the customer agreed to the other one.
- Quick edit writes only the field that was changed, and refuses if it changed elsewhere meanwhile. The same for the internal note.
- The site can be shown in a frame only by itself. Reason: another site could trick a signed-in admin into clicking.
- `public/_headers` stays after launch; only its X-Robots-Tag line goes.
- The "Виж услугата заточване" button on the home page is removed. Reason: it led to its own section; it can return when there is a page for it.

**2026-12-25: The shop's texts are edited in the admin.** The user wants to change texts without files or asking Claude.
- Changed texts are rows in D1; the files keep the originals, which can be put back per text.
- A legal page is one plain text box (lines, "# heading", "- list"). Reason: easiest to edit and to paste a lawyer's version into.
- Company details are typed once and filled into the legal pages. The user marks a legal page as final there, once nothing in [brackets] is left.
- The order button's wording can't be edited. Reason: the law prescribes that it names the obligation to pay.
- The legal pages are rendered per request and cached like the others. Reason: as fixed files they couldn't show a change.

**2026-12-25: Finished, checked changes go to staging without asking.** The user's choice: they review on staging. Production still
needs an explicit request each time.

**2026-12-25: Free shipping for orders over 120 EUR, announced in a bar above the menu.** The user's choice. It changes the 2026-10-29
decision (the customer always pays the courier): up to and including 120 EUR that still holds.
- The amount is one setting in /admin/texts/. Reason: the bar, cart, legal pages and orders can't disagree.
- The order stores whether shipping was free. Reason: a later change of the amount must not alter a promise already made.

**2026-12-25: Global products were imported as drafts with stock 0 and no photos.** Reason: only the user knows what can be supplied, and
the photos on the source site belong to someone else.

**2026-12-25: Product names start with the brand ("Global G-2 нож на готвача 20 см").** The user's choice, for search engines. The separate
brand line is hidden for such names, so the brand shows once.

**2026-12-25: The Global products use the photos from gamaelit.bg.** The user states that they have permission to use them. They are
cropped, turned and cleaned for a consistent look, not to hide where they come from; logos on the knives stay.

**2026-12-25: A longer delivery time is written in the product's summary, not in its own field.** The product page finds "Доставка до N
работни дни" there and shows it in a highlighted box. No new column or admin field for something 50 products already have in their text.

**2026-12-25: Main product photos lie on coloured paper (the user's choice, after knifewear.com and sharpedgeshop.com).** Only where the
result looks real; otherwise the white photo stays. The background is ours, the knife itself is not redrawn.

**2026-12-25: Main product photos stay on white; coloured paper is dropped (replaces the entry above).** The user found the quality poor and
left the choice to Claude. Many originals are small pictures enlarged to 3000 px, which a dark, detailed background shows and white
hides. It needs sharp original photos, best taken on real paper.

**2026-12-25: The Yaxell products are published on staging with stock 1 and photos from gamaelit.bg.** Made by Claude: the user's choices for
Global (stock 1 "for now", permission for the photos, price before the discount) are taken to cover Yaxell, from the same shop.

**2026-12-25: The longer delivery time on product cards is a strip under the photo.** Knives point in both directions, so no corner is always
free.

**2026-12-25: Product cards show the second photo on hover, only with a mouse.** The user's wish. Touch screens don't load the extra photo.

**2026-12-25: Free shipping is off, and the bar above the menu shows what customers say (replaces the free shipping entry above).** The user's
choice. The setting stays in /admin/texts/, empty, because orders already placed keep their promise.

**2026-12-25: The reviews bar is a summary in our own words, with the real Google rating, linked to Google.** No quotes or names: the reviews
belong to the people who wrote them. No claim that every customer was happy; the rating shown includes the bad reviews.

**2026-12-25: Menu groups are made from the product's Type, in code; brands come from the products.** Nothing extra to fill in per product.

**2026-12-25: Best-selling is counted from orders and stays out of the menu until 4 different products have sold.** A list we made up would
mislead customers.

**2026-12-25: The reviews bar moves slowly, not at all still, for visitors who ask for less motion.** Same as the duck; the button stops it.

**2026-12-25: Stock 1 per product is the real number for launch, and the permission for the gamaelit.bg photos covers Yaxell.** Confirmed by the user.

**2026-12-25: Petty is up to 12 cm, Utility above that and under 16 cm.** The user wants every small knife to be one or the other; the length
where they part was my choice. Knives with a job of their own (Santoku, Deba, bread, cheese, steak, filleting, boning) keep it.

**2026-12-25: The knife quiz uses fixed rules, not AI.** Free, instant, and it can only suggest knives that are in stock. AI would cost money per
visitor, need a key and could invent products.

**2026-12-25: The supplier check changes delivery time and stock by itself, never prices.** Only when their page changed since the last check, so
what the owner sets by hand stays. A page that can't be read or understood changes nothing; a missing page counts after two days in a row.

**2026-12-25: The old sharpening prices (2020, in leva) are not published.** They would mislead customers.

**2026-12-25: Petty and Utility are one category; shorter knives (up to 10 cm) are Paring (replaces the Petty/Utility entry above).** The user's
definition: paring 7–10 cm, petty/utility about 12–15 cm. The few 10.5–11 cm knives went to Petty / Utility (my choice).

**2026-12-25: While all goods come from Gama Elit, their availability is ours.** The user: "If Gama Elit runs out, I run out." Own stock comes later.

**2026-12-25: Prices follow Gama Elit's regular price, and a sold product returns to stock 1 while they still have it (replaces "never prices"
and "stock 1 is the real number" above).** The user's decision. A change over 30% waits for approval in /admin/supplier/, because it may be a
mistake on their site. After a sale the page is read again first, so nothing goes back on sale unchecked.

**2026-12-25: The supplier check runs every 12 hours and reads everything at once (replaces "every 10 minutes").** The user's choice. A sold
product therefore stays sold out for up to 12 hours; the order in the admin links to the supplier's page for checking by hand.

**2026-12-25: Care notes are chosen from the knife's handle and steel, not typed per product.** Nothing extra to fill in; the texts are in the admin.
Pakkawood counts as wood.

**2026-12-25: The specifications have one row for the blade ("Острие") with steel, layers and hardness.** The user's wish: "Стомана" and "Острие"
repeated each other. Putting the hardness there too was my reading of it.

**2026-12-25: Product pages name only the 14 days for returns, no shipping place or delivery time.** The user's choice. The 30-day note stays.

**2026-12-25: "Стомана", "Твърдост" and "Острие" are separate rows again (undoes the entry above).** The user saw the merged row and preferred them apart.

**2026-12-25: Care texts: no dishwasher for wooden handles and carbon steel; other knives only so that nothing touches them.** The user's rules. The
text says "if you wash it in a dishwasher", not that it is recommended. No advice on blocks or magnets.

**2026-12-25: The slim menu bar shows the name "Карник Точи" in the heading font, not the logo.** The round logo was too small to read there and the
user didn't like the duck alone. Phones have no room for the name, so it is left out there.

**2026-12-25: Global G-28 and GF-27 are "нож за дране" (skinning knives), type "Нож за дране".** The user's correction; the supplier calls them "нож за
месо". They stay in the group "За месо", their page addresses are unchanged, and the quiz no longer suggests them for meat.

**2026-12-25: The workshop postcard on the home page doesn't move on hover or tap.** The user's wish.

**2026-12-25: Staging is deployed only with `scripts/deploy-staging.sh`.** A bare `wrangler deploy` after an ordinary build published to production by
mistake that day.

**2026-12-26: Main photos may come from other dealers when gamaelit.bg has no sharp one.** The user asked for it and states there is permission. Only a
picture of exactly the same model, whole, on white; never mirrored or redrawn. Sites that refuse automated visits are left alone.

**2026-12-26: Sharpening prices stay off the site for now.** The user's choice.

**2026-12-26: Online withdrawal at /otkaz/ (чл. 52а ЗЗП, in force since 2026-09-24).** The user left the choices to me; no lawyer has seen it. Read from the
published law: the link says "Откажете се от договора тук" and the button "Потвърждавам отказа" (not editable in the admin). Required are only the three things the
law lists: name, what identifies the order, email. Two steps, no JavaScript and no login. The confirmation with content, date and time is emailed at once; if that
fails, it is retried by the 12-hourly cron and shown in red in the admin, because the law's limit is the end of the working day.

**2026-12-26: No statement of withdrawal is refused.** Unknown number, late date or already handled: it is saved, and the owner decides. Refusing a valid one would be the
breach, and an answer about the number would tell strangers which orders exist. It changes neither the order's status nor the stock, since anyone can type a number.

**2026-12-26: The order email names the 14 days and links to the conditions and to /otkaz/.** Without the information about withdrawal the period grows by a year (чл. 51).

**2026-12-26: Care texts reworded by the user.** Dishwasher: "Не препоръчваме … но ако го правите …"; wood: "… за да не се пресуши".

**2026-12-26: The withdrawal link says "Отказ от поръчка в срок" and is only in the footer and on the returns page.** The user's choice; replaces the wording and
the order email paragraph of the two entries above. The law allows "a similar unambiguous phrase". The confirm button keeps the law's words.

**2026-12-26: The withdrawal link says just "Отказ от поръчка".** The user dropped "в срок".

**2026-12-26: Repairs and custom work are a section of the sharpening page, not a page of their own.** The user's list of services; no prices, as for sharpening.

**2026-12-26: The sharpening page sends coarse work in Varna to Майстор Иво and Japanese knives to ул. Рали Мавридов 35; Sofia takes everything.** The user's
division. The page says what each is best at, never that another is worse.

**2026-12-26: Sofia's card says it is specialised in knives and also takes the rest (replaces "for everything"); no "едра работа" for Майстор Иво, just the list of what he is best at.** The user's correction.

**2026-12-26: Drawings of the duck keep the logo's look: its body, face, feet and colours, and its calm expression.** The user's wish, after two freer versions. Only the
last sharpening step (sharp tools back) is overjoyed. They are small, emoji-sized, top right in each step's card.

**2026-12-26: The first two sharpening steps have ordinary emojis (📞, 📦); only the last has the duck.** The user's choice.

**2026-12-26: Tojiro comes from a second supplier, nojovete.bg, with the same rules as Gama Elit.** The user's request: all products of its list, "изчерпан" there is
sold out here, price before discount. Its prices are not followed automatically: they are not in its pages, and the address that serves them forbids
automated visits. Its robots.txt asks for 10 seconds between pages, so a check reads 60 pages and runs every 6 hours.

**2026-12-26: Main photos of all knives: white, tip up, same tilt; another dealer's photo of the same model when the supplier's can't be brought to that.** The user's
instruction. Turned, never mirrored, so a knife photographed from its other side points up-left.

**2026-12-26: Fuji Cutlery is a brand of its own (everything numbered FC-), made in Japan; Tojiro's texts mention Fujitora and Fuji Cutlery Corporation.** The user's correction.

**2026-12-26: Permission for photos: the user says there is one from nojovete.bg and the seven other dealers used until then.** New dealers since then are listed in HANDOFF.

**2026-12-26: Kengata counts as a chef's knife, Mukimono as Usuba, Sabaki and Garasuki as boning knives.** So they appear in the menu's existing groups; the names keep the Japanese word.

**2026-12-26: A failed supplier check is emailed to the shop, once per problem and again after a week.** The user asked for a way to know. Not after every check, or the
emails would be ignored. nojovete.bg is read every 3 hours (replaces every 6), because it now has 196 products.

**2026-12-26: nojovete.bg's prices are followed only once they give a feed or agree in writing to the price address being read.** That address forbids automated visits; the
user's permission from them was about photos.

**2026-12-26: The duck is paused at first on screens up to 910 px, and grins when play is pressed.** The user's wish: too much motion. The moving emojis and reviews stay.

**2026-12-26: nojovete.bg is read from the address its own pages load products from (core.expozy.com), with prices.** The user says nojovete.bg permits it; that replaces
the entry above about waiting for a feed, and its robots.txt is overridden only by that permission. Its product pages refuse our server with a human check, which we don't
get around. The whole list is read (13 requests, 2 seconds apart, every 12 hours); half a list changes nothing.
