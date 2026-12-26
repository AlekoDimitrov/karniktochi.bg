# Handoff

Rewritten at the end of every task. Last updated: 2026-12-26, after the nojovete.bg price check. Older detail: docs/HISTORY.md. Launch steps: docs/LAUNCH.md.

**Check first next session:** the first nojovete.bg run from its product list (2026-12-26, 19:00 UTC) had not happened when the session ended. In /admin/supplier/: no problem listed,
nojovete.bg products checked after that time, and no unexpected price changes.

**Next step:** the user's: "Needs me" below. Production was not touched: nothing deployed, no production database or bucket used.

## Latest task: Sakai Takayuki, Misono, Fuji Cutlery, alerts, the duck (user's requests, 2026-12-26)

- **85 more products from nojovete.bg** on staging, published: 72 Sakai Takayuki, 10 Misono, 2 King stones, 1 Naniwa stone holder. 25 are sold out there and here. Left out:
  the camellia oil (already in the shop) and the second listing of Ginga Gyuto 21 cm (their number 07884 stands twice, €255.13 and €299; the €299 one is in). SQL:
  ~/karniktochi-backups/sakai-misono-products-2026-12-26.sql; staging before it: staging-before-sakai-2026-12-26.sql.
- Photos as the standard asks. 24 come from other dealers (seisukeknife, globalkitchenjapan, tallinn-cutlery and others): the user says there is permission from nojovete.bg and
  the seven dealers of the Tojiro and earlier photos; for these new ones none has been mentioned. Sources: ~/karniktochi-backups/sakai-photo-sources-2026-12-26.json.
  The set with the magnetic stand is put together from the single photos of its models. The Misono UX10 Gyuto 21 cm photo shows the back, where the hollows are faint.
- **Fuji Cutlery is a brand of its own**: the 8 FC- knives (Toushu, Reigetsu), with new page addresses, all made in Japan (the user's word; the supplier's page says otherwise for
  Reigetsu). The Tojiro texts say it is also known as Fujitora and belongs to Fuji Cutlery Corporation; search finds "Fujitora". AJ-3: cherry wood, ebony ring only.
- **Failed supplier checks are emailed** to `SHOP_NOTIFY_EMAIL` (`src/lib/supplier-alerts.ts`, migration 0009): site down or changed, a page unreadable or without a price 3 checks in a
  row, a supplier not checked for 24 hours. Once per problem, again after a week. The same list is in /admin/supplier/. If the cron stops altogether no email can go out; only
  that page shows it. The first real alert went out on 2026-12-26 (nojovete.bg).
- **nojovete.bg: prices and stock are both followed now, from its product list** (`readNojoveteList` in `src/lib/supplier.ts`; core.expozy.com, 13 requests, at 7 and 19 UTC). Its
  product pages show our server a "Just a moment" check (403), which failed the first automatic run on 2026-12-26. The list answers our server. Compared before the switch:
  195 of 196 products read, all with our stored price and stock (the blade protector has 7 sizes, so its prices are set by hand).
- **The duck waits paused up to 910 px wide**; pressing play starts it with a grin, on every screen and also with reduced motion.

## Before that: Tojiro from nojovete.bg (user's request, 2026-12-26)

- 111 products on **staging**, published: 100 single knives, 8 sets, a knife bag, camellia oil (brand Tsubaki), a blade protector in 7 sizes. 12 were "изчерпан" there and are
  sold out here (`supplier_links.state` out, `paused_stock` 1, so they return by themselves). The others have stock 1. SQL as imported (as drafts, published after
  the photos): ~/karniktochi-backups/tojiro-products-2026-12-26.sql.
- Prices are nojovete.bg's before discount.
- **Supplier check**: `SUPPLIERS` in `src/lib/supplier.ts`; nojovete.bg has its own cron.
- 126 photos (111 main, 15 extra). 7 main photos are from other dealers; the user says there is permission from them and nojovete.bg. Sources:
  ~/karniktochi-backups/tojiro-photo-sources-2026-12-26.json.
- Checked on staging: all 111 pages open with the right name, price, photo and sold-out state. The first automatic nojovete.bg run hasn't been seen yet:
  look at /admin/supplier/ the day after.
- Search finds "тоджиро" (dzh = j in `src/lib/search.ts`).
- F-902 to F-906, F-908, F-912, F-941 and F-741 are carbon steel, the first in the shop: they show the carbon steel care note.

## Before that: online withdrawal, care texts (user's requests, 2026-12-26)

- **/otkaz/** (`src/lib/withdrawal.ts`, `src/pages/otkaz/`, table `withdrawals` in migration 0008): form → check → "Потвърждавам отказа" → page with date
  and time, plus the confirmation email (`RESEND_API_KEY` needed). Linked as „Отказ от поръчка“ from the footer of every page and the returns page; not from
  the thank-you page or the order email (the user's choice).
  Why it is built this way: DECISIONS 2026-12-26. Texts in Texts → Online withdrawal.
- **Admin → Withdrawals**: the matching order, the refund date, a warning when neither name nor email matches, "Mark as done", "Send confirmation again".
  Orders with one carry a badge. Order status and stock are changed by hand, as before.
- The saved returns, terms and privacy texts on staging got only the sentences about it. All saved texts before:
  ~/karniktochi-backups/staging-texts-before-withdrawal-2026-12-26.json.
- The three care texts (all knives, dishwasher, wood) are the user's own wording.
- **/zatochvane/ names three workshops** (Карник Точи in Sofia; Майстор Карник, ул. Рали Мавридов 35, and Майстор Иво in Varna) and what each is best at, from the
  user's words. The Varna phones are from the Google listings the user sent. Varna opening hours are from there too (2026-12-26). Майстор Иво's address is from the user. Missing: Sofia's usual hours (its listing showed only the holiday closing, 26 December to 1 January); a field for them is in Texts → Sharpening page.
- **The home page is centred up to 910 px wide** (one column): titles, texts, buttons, category tiles. Product cards and the quiz keep their layout.
- The user wants the shop's mail at another address than the Proton one: in Cloudflare Email Routing, both team@ and orders@; the new address isn't known yet.
- /zatochvane/: "София" and "Варна" in the intro are links down to the workshop cards (made from the text, so it stays editable).
- **The sharpening steps** are white cards, number top left, 📞, 📦 and the logo's duck overjoyed with its knife (`StepDuck.astro`, SVG) top right. The user liked only the
  last duck, so the first two are ordinary emojis. The steps
  (`SharpeningSteps.astro`) are on /zatochvane/ and on the home page, there instead of the line about the workshops (`home.sharpeningText` is gone).
- **Moving emojis** of what the workshop sharpens, under the home page title (`hero.tools`, editable in Texts → Home page; the reviews bar's pause button stops them too; on desktop
  exactly as wide as the two buttons under them).
- **Arrow back to the top** on every shop page, bottom right, once the visitor is a screen down (`src/scripts/to-top.ts`, in `Layout.astro`). Not in the admin.
- The workshop photo's caption says "~1980" instead of "1970-1985" (the user).
- **/zatochvane/** has a section "Ремонт и работа по поръчка" with six services (the user's list): stone sharpening, edge repair, thinning, custom grinds, polishing,
  handles. The wording is mine, for the user to check; it is editable in Texts → Sharpening page. The user edits that page there, so look at the saved texts first.

## Before that: sharper photos, ЕИК (user's requests, 2026-12-26)

- 127 of the 214 main photos showed a knife under 1,000 real pixels long, enlarged to 1,800. **36 were replaced** on staging: 20 with the full-size
  original from gamaelit.bg (its pages show enlarged copies; the original is the same address without `cache/` and without `-3000x3000`), 16 with the product shots of
  chefscomplements.co.nz (a New Zealand dealer). The user said to look on the internet and that there is permission; no written one has been seen.
- 91 stay as they were: no sharper picture of exactly that knife, whole and on white, was found. The makers' official shops
  (globalknives.co.uk, globalcutleryusa.com, yaxell.co.jp) refuse automated visits. Best next step: ask Gama Elit for Global's and Yaxell's own picture files.
- Not to use: the dealer's G-11 photo is the left-handed G-11L, its GN oriental 20 cm has hollows ours doesn't have.
- Records before and the source of each photo: ~/karniktochi-backups/staging-photo-rows-before-sharper-2026-12-26.json and sharper-photo-sources-2026-12-26.json.
  The replaced files are still in the staging bucket, so a photo can be put back.
- The supplier link of "Yaxell Ran 69 нож на готвача 25,5 см" was unreadable (a space in the address); corrected on staging, the page opens and
  matches our price and delivery time.

## Before that: categories, sharpening page, quiz, daily supplier check (user's requests, 2026-12-25)

- **Types**: Nakiri, Usuba, Deba and Yanagiba are separate menu groups; "Сашими" is gone (its two knives are Янаги). Knives under 16 cm are
  Paring (up to 10 cm) or Petty / Utility (one group, above 10 cm). Kept their own type: small Santoku, Deba 12, bread, cheese, steak, filleting and boning knives, sets.
  Filleting and boning are one group. Changed with SQL on staging; undo file: ~/karniktochi-backups/staging-product-types-before-petty-utility-2026-12-25.sql.
  Product names say Paring and Petty (user's wish); knives named for one job ("нож за домати/зеленчуци", "нож на готвача") keep that name.
  Search still finds them by "белене" and "универсален". Texts before: ~/karniktochi-backups/staging-product-texts-before-paring-petty-names-2026-12-25.json.
- **/zatochvane/** (`src/pages/zatochvane.astro`, texts in Texts → Sharpening page). Facts from nojovete.bg (same company) and its 2020 page in the
  web archive. For the user to confirm: the list of tools; prices stay off the page for now (the user, 2026-12-26); opening hours and return courier cost
  are missing because only old ones were found.
- **Quiz** beside the duck and at /izberi-nozh/ (`src/lib/quiz.ts`, `Quiz.astro`, texts in Texts → Knife quiz). Fixed rules, no AI, only products in stock.
- **Supplier check** (`src/lib/supplier.ts`, tables of `migrations/0006_supplier.sql`, page /admin/supplier/): a cron trigger every 12 hours (05:00 and 17:00 UTC) reads
  all gamaelit.bg product pages, 3 at a time. It changes the 30-day note, the stock (0 while they have none) and the price (theirs before discount; over 30% waits for a yes on that page; a price
  the owner typed stays). After a sale the stock goes back to 1 at the next check if they still have it. Orders in the
  admin show the supplier's last answer per item. A cancelled order can leave a stock of 2: harmless while all goods are theirs.
  New products need a row in `supplier_links` (product_id, url). The table has to be copied to production with the products at launch.

- **Sticky menu**: past the header, `.is-stuck` turns it into a slim fixed bar (script in `Header.astro`) with the shop's name instead of the logo; up to 1040 px without the search field, on phones also without the name.
- **Care notes** on product pages depend on the knife (`src/lib/care.ts`): every knife, dishwasher, wooden handle (also pakkawood), carbon steel. Read from the
  Steel and Handle fields. Texts in Texts → Shop and product pages.
- **Specs table**: "Стомана", "Твърдост" and "Острие" are separate rows. One merged row was tried on 2026-12-25 and the user preferred them apart.

## Before that: search, menu groups, reviews bar (user's request, 2026-12-25)

- **Search**: /tarsene/?q=… (`src/lib/search.ts`), the field is in the header. Cyrillic or Latin, model numbers with or without a dash. Not cached.
- **Menu "Ножове"**: shop (all kitchen knives, new, best-selling, sets), by brand (/marka/{brand}/, from the products), by type and by use
  (/kategoriya/{group}/). Groups are in `src/lib/collections.ts` and go by the product's Type; the admin form suggests the known types.
  Only groups with products show. A new type has to be added there to appear in the menu.
- **Best-selling** counts real orders (not cancelled or refused) and appears in the menu once 4 different products have been ordered. Staging has none yet.
- **Reviews bar** replaces the free shipping bar (`ReviewsBar.astro`, texts in Texts → Menu, footer and contacts). The texts are a summary of the
  52 Google reviews (4.8 of 5) read on 2026-12-25, not quotes. The rating stays in view, the rest moves (user's wish). Rating and count are typed in: update them now and then.
- **Free shipping is off** (`shipping.freeOver` empty); its sentences are out of legal.ts and the texts saved on staging
  (backup: ~/karniktochi-backups/staging-legal-texts-before-removing-free-shipping-2026-12-25.json). The mechanism is still there.
- **Product page**: lines like "Твърдост: 63 HRC." in a description are shown as rows of the table (`splitSpecs`, `specRows` in `src/lib/catalog.ts`).
- Cards in a half-empty last row keep their size (`.grid` is a CSS grid).
- The user confirmed: stock 1 per product is the real number for launch; the gamaelit.bg photo permission covers Yaxell.
- After a deploy, new addresses can answer 404 for some minutes while the old version is still being replaced; seen on staging.
- The shop intro under the title of /produkti/ is empty for now (user's choice).

## Before that: Yaxell knives and the hover photo (user's request, 2026-12-25)

- 100 Yaxell products on **staging**, published, stock 1 each. Same rules as the Global import below: price before
  the discount, own texts, white photos. 27 have the 30-day delivery sentence. SQL as imported: ~/karniktochi-backups/yaxell-products-2026-12-25.sql.
- Left out of the source list (108 entries): a pot, a soap dispenser, a cheese knife, three Movax Blue Breeze items, a Global knife (G-77)
  and a double entry of the Kiritsuke YL-37234.
- "Yaxell Ran 69 нож на готвача 25,5 см" has no model number: its name, price and delivery time come
  from the list on gamaelit.bg; its page opens since 2026-12-26 and agrees. The year 1932 in the company story is from gamaelit.bg only.
- 203 photos, from gamaelit.bg; the user's permission was given for the Global photos and is taken to cover these (DECISIONS).
- The sets have a `created_at` one hour earlier than the single knives, so the shop doesn't open with a page of sets.
- Product cards show the second photo while the mouse is over them (`.card__second`); not on touch screens, and only where there is a second photo.
- The longer delivery time on a card is a strip under the photo (`.card__delivery`), because Yaxell knives point the other way and the
  old corner label would have covered the handles.
- Removing a photo could leave two photos with the same position: fixed (`renumber` in `src/lib/photos.ts`), data repaired.
- 45 replaced photo files of the Yaxell sets are still in the staging bucket; nothing links to them.

## Before that: Global knives (user's request, 2026-12-25)

- 114 Global products on **staging**, published at the user's request, stock 1 each (a placeholder the user chose "for now"). Sizes, model numbers and
  the price before discount are from gamaelit.bg. 50 have "Доставка до 30 работни дни." in the summary.
- Names start with the brand; "нож" only in "нож за/на …"; "алвеоли". Descriptions: series, specifications, company story; never what the
  knife does (user's wish). A name that starts with the brand isn't preceded by it again (`brandLine` in `src/lib/catalog.ts`).
- Photos: 168 on staging (a main photo for all 114, extras for some), from the product pages on gamaelit.bg. The user confirmed on
  2026-12-25 that they have permission; no written confirmation has been seen (the user was advised to keep one). Main photos were brought to one style (white, same
  angle, 4:5); extras only where the photo shows that exact knife. The files are in the staging bucket only.
- GF-32 is a small chef's knife (the user), renamed to "малък нож на готвача"; its address changed with it.
- "Доставка до N работни дни" in a summary is shown in an orange box above the buy button (`splitDeliveryNote`); /dostavka/ has a section
  about it, in the file and in the text saved on staging (backup in ~/karniktochi-backups).
- Phones show two products per row (`.grid`, max-width 640 px).
- Main photos are on white again for all 114. Coloured paper was tried twice and dropped (DECISIONS); only GZ-80, which the user liked, keeps
  its paper photo, as the second one. Scripts and finished pictures: ~/karniktochi-backups/photo-paper-tool on the user's computer.
- The returns page on staging now says team@karniktochi.com (was teams@).
- For launch: copy the products from staging to production (LAUNCH step 11).

## Before that: free shipping above 120 € (user's request, 2026-12-25)

- One setting, Texts → Menu, footer and contacts → Free shipping (`shipping.freeOver`), feeds the bar above the menu, cart, checkout,
  legal pages (`{безплатна доставка над}`) and new orders. Only totals above it count; empty switches it off (`src/lib/shipping.ts`).
- Each order stores `free_shipping` (migration 0005); the admin list, thank-you page and emails show it.
- On staging, the owner had already edited the legal pages and marked them final; four delivery sentences in the saved `legal.terms` and
  `legal.delivery` were corrected in the database, the rest left as written.

## Before that: texts in the admin (user's request, 2026-12-25)

- /admin/texts/: company details, the four legal pages (one plain text box each), home, menu/footer/contacts, shop, cart/checkout, the
  customer's email. Changes are in D1 (`texts`, migration 0004); the files hold the originals. Tried locally on desktop and at 390 px.
- Terms: company name, ЕИК and registered address filled in, VAT line and two sentences removed, as the user asked.
- Pushed and deployed to staging on 2026-12-25 (migration 0004 applied). Customer pages checked there; saving a text in the staging
  admin needs the user's login and hasn't been tried there yet.
- The user looks at changes on staging, not on a local version.
- The ЕИК is 204951634 (the VAT number is BG204951634): right on staging, and since 2026-12-26 in the file too. The return address is filled in on
  staging (ул. Цар Самуил 123, София). /dostavka/ in the file still says "Не доставяме извън България".

## State

- Branch `products-in-d1`, pushed to GitHub. Not merged into main.
- https://staging.karniktochi.com runs this branch, with 410 published products (114 Global, 100 Yaxell, 196 from nojovete.bg) and their photos.
- Checks: `astro check` 0 errors, 506 tests pass, build and `check:admin-paths` pass.
- CPU, local, 1,000 sizes: every customer page 3–8 ms, placing an order 9.5 ms. On staging single first requests took up to 16 ms
  (Workers Paid is on; most page views come from the cache and use none).

## Needs me

1. Look through the products, prices and photos on staging.
2. Choose the texts in docs/content-proposals.md.
3. A lawyer's review of the four legal pages. Ask also about: the online withdrawal function (built, not checked by a lawyer; is „Отказ от поръчка“ clear enough
   under чл. 52а ал. 2, and where do customers get the written withdrawal information, now that the order email has none), VAT registration, and two
   points in the saved returns text: чл. 54 ал. 1 ЗЗП says the delivery cost is refunded too (the text promises only the price; here the customer pays the courier directly), and ал. 4
   lets the shop wait for the goods *or proof they were sent*, whichever is first (the saved text says only the goods; the withdrawal page says both).
   The saved privacy text also has an empty "счетоводител:;".
4. The accountant's answer on receipts for cash on delivery.
5. The dashboard steps in docs/LAUNCH.md, part A (photo bucket, admin login, email key, DNS, and the recommended Turnstile check against
   fake orders).
6. The click list below, on staging.
7. The launch itself: LAUNCH.md parts B and C.

## Click list for staging (with a real phone where it says so)

1. Log in at https://staging.karniktochi.com/admin/products/ and publish the archived "ДЕМО продукт 1" (only for this test). It should show in the shop at once.
2. Add three photos to it from the phone, one of them large (over 2,100 px).
3. Drag the photos into another order on the phone; reload; the order stays.
4. On the phone, open the product, tap the photo, swipe, pinch and double-tap; Back closes the photo.
5. Order it with the email orders@karniktochi.com. The thank-you page shows the number.
6. Both emails arrive (orders@ and team@).
7. In /admin/ the order is under "To call"; set it to "Called" and write a note.
8. Set the order to "Cancelled"; the stock goes back up.
9. Remove one photo; it disappears from the shop.
10. Archive the product again.

## Not verified

- Anything in the staging admin after this deploy, including emptying the cache after a save and removing photo files from storage: it needs
  the user's login (items 1, 7–10 above). The same code was clicked through locally.
- Real phones and real screen readers. That the two test-order emails arrived: no send error was logged, but the mailbox wasn't seen.
- The cart's in-place redraw, the admin's double-submit and unsaved-typing guard, and the photo view fixes were checked in the
  browser or by reading, but have no automated test (the project has no browser tests).

## Review findings (three separate reviewers, 2026-12-25) and what happened

Security:
- One request could reserve all stock, no limit on orders: **reduced** (20 pieces an order, 5 attempts a minute per address). Someone determined
  can still place fake orders; Turnstile is the real answer (LAUNCH.md step 7).
- Order emails could be used to spam strangers: **fixed** (3 a day per address, no links or adverts from the form).
- A strange name or address could stop the shop's own email: **fixed** (strict address check; the shop's email is retried without them).
- Admin could be shown inside another site: **fixed** by headers. The cookie setting "SameSite: Lax" is the user's (LAUNCH.md step 4).
- No size limit on the order request; missing protective headers; email errors could log addresses: **fixed**.
- Staging's checkout is public and sends real email: **not changed**; the same limits apply now. Access on all of staging would be a dashboard step.
- HSTS: **later**, LAUNCH.md part D.

Checkout and admin:
- A lost answer led to a second order: **fixed**. Order at a price the customer didn't see, or with items from another tab: **fixed**.
- Names over about 48 letters couldn't be created or searched: **fixed**.
- A stale tab put back an old price or erased a note: **fixed**. Typing in other rows lost on save: **warned about**.
- Quantity silently cut to 99: **fixed** (clear limit of 20). Adding to the cart could lower the quantity and say "added": **fixed**.
- Double submits; SKUs couldn't be swapped; two split-second admin races; a photo removed and added again could break: **fixed**.
- Photo view: a photo that failed to load stayed blank; dead Back step after a reload: **fixed**.
- An order placed between the backup and the typed confirmation of the production reset isn't in the backup: **won't fix**, the reset is
  only for before the launch.

Accessibility and phone:
- Cart lost the keyboard focus and swallowed a tap; footer focus invisible: **fixed**.
- Cart controls without product names, messages not announced, checkout errors not tied to fields, focus lost after a failed send, faint field
  borders: **fixed**.
- Faint current-page mark, contradictory pause button, silent price and "added" changes, dead "Виж услугата заточване" button (removed), long
  words with doubled text size, small footer and cart links: **fixed**.

All decisions made alone: docs/DECISIONS.md, the two entries of 2026-12-25.

## Good to know

- While testing, two requests with made-up data and a made-up key reached Resend from this computer and were refused (401). The test was fixed.
- Three photo files of an earlier test (`products/demo-1/9e31149e91ecaaae-*`) are still in the staging bucket. Nothing links to them.
- Local wrangler and `astro dev` also apply the order limit: the 6th order in a minute gets 429. For `scripts/profile.mjs storefront` raise it in
  the built `dist/server/wrangler.json` and give `pv-0750` enough stock.

- **Mistaken production deploy, 2026-12-25 21:48**: a chained command ran `wrangler deploy` after a failed check, with a production build in `dist/`. Worker
  `karniktochi` got version 63120150 (before: fa9a310d, from 2026-10-29), only on its workers.dev address, and its 12-hour cron was set. karniktochi.com was not
  attached (error 100117: it already has externally managed DNS records, which the launch will meet too). No migration or database command was run on
  production. Left in place (user asked for a suggestion, 2026-12-25): the launch deploy replaces it.
