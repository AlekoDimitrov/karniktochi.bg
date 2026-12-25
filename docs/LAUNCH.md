# Launch runbook

Do the steps in order. **[You]** is something only you can do (Cloudflare or Resend dashboard, your own terminal, a
decision). **[Claude]** is something to ask Claude for. A production deploy happens only when you ask for it.

Until step 15 the shop stays hidden from search engines, but from step 10 anyone who knows the address can open it.

## A. Before launch day, in any order

1. **[You] Legal and accounting.** A lawyer checks the four legal pages; the accountant answers how receipts work for cash
   on delivery. Ask the lawyer in particular about the online "withdraw from the contract" function that EU rules
   (Directive 2023/2673) require from web shops since June 2026: the site doesn't have one, only the form and email.
2. **[You] Texts.** On staging, open Admin → Texts and change what you like; `docs/content-proposals.md` has suggestions. When a legal page is
   checked and complete, tick "This page is final". No group should be left with "Draft" or "to fill in".
3. **[You] Photo storage.** Cloudflare dashboard → R2 → Create bucket: name exactly `karniktochi-media`. Then in the bucket's
   Settings → Custom Domains → add `media.karniktochi.com`. Leave the "Public development URL" (r2.dev) off.
4. **[You] Admin login.** Zero Trust → Access → Applications → Add → Self-hosted. Domain `karniktochi.com`, path `admin`, the
   same policy as "Karnik Tochi staging admin" (only your email). Send Claude the "Application Audience (AUD) Tag"; it isn't
   a secret. In the application's Settings → Cookie settings, set "SameSite" to **Lax**, here and on the staging one.
5. **[You] Email key.** resend.com → API Keys → Create: name `karniktochi-production`, "Sending access", domain
   karniktochi.com. Then in your own terminal, in the project folder: `npx wrangler secret put RESEND_API_KEY --name karniktochi`
   and paste the key there. Never paste it into a chat.
6. **[You] DNS.** Dashboard → karniktochi.com → DNS: there must be no A, AAAA or CNAME record for `karniktochi.com` itself
   (the deploy creates its own and stops if one exists). Leave the MX and TXT records alone: they are your email.
7. **[You] Fake orders (recommended).** The site takes at most 5 orders a minute from one address and 20 pieces an order. Someone
   determined can still reserve stock with fake orders. Cloudflare's free Turnstile check stops most of that: dashboard →
   Turnstile → Add widget for karniktochi.com and staging.karniktochi.com, then ask Claude to add it to the checkout.
8. **[Claude]** Puts in the AUD (`ACCESS_AUD`, and `ACCESS_TEAM_DOMAIN`
   `karniktochi.cloudflareaccess.com`, in the top-level `vars` of `wrangler.jsonc`), runs all checks, and shows you the result on staging.

## B. First production deploy, still hidden from search engines

The old site at karniktochi.kalekcho.workers.dev stops working between steps 9 and 10. It has no real customers.

9. **[You] Empty the production database.** In your own terminal: `node scripts/reset-db.mjs production`. It lists what is there,
   saves a backup to `~/karniktochi-backups/`, and asks you to type a sentence. Everything in it is test data
   (DECISIONS 2026-10-29); stop if you see orders you recognise as real.
10. **[Claude]** Right after that, on branch `products-in-d1`: `npm run build && npx wrangler deploy` (**without** `LAUNCH=1`).
   This attaches karniktochi.com. Then checks: the home page opens over HTTPS, has `X-Robots-Tag: noindex`, and
   `/admin/` goes to the login.
    Then copies the texts edited on staging into the production database: `npx wrangler d1 export karniktochi-staging --env staging
    --remote --table texts --no-schema --output texts.sql`, look at the file, then `npx wrangler d1 execute karniktochi --remote --file texts.sql`.
11. **[Claude, when you ask]** Copies the real products and their photos from staging to production.
    Also the table `supplier_links`, after the products, so the daily supplier check follows them.
    **[You] Real products.** Log in at https://karniktochi.com/admin/products/, click "Archive all demo products", then add your
    products and photos as **drafts**. Check each with "Preview".
12. **[You] Test order.** Publish one product, order it with your own phone and orders@karniktochi.com, check both emails,
    then cancel the order in the admin.

## C. Launch

13. **[You]** Publish the products.
14. **[Claude]** Removes only the `X-Robots-Tag` line from `public/_headers` (the other lines protect the site), commits, and builds with `LAUNCH=1 npm run build`. The build warns if a legal page is
    still a draft or a `[placeholder]` is left: stop there and fix it.
15. **[Claude]** `npx wrangler deploy`. **The shop is now public.**
16. **[Claude]** Checks: no `X-Robots-Tag` and no robots meta tag on the home page, a product and an image;
    `/robots.txt` allows the shop, names the sitemap and has nothing added by Cloudflare; `/sitemap.xml` lists the products;
    no demo products; `/admin/` still asks for a login; the second request to a page is a cache `HIT`.
17. **[Claude]** Once karniktochi.com works: `"workers_dev": false` in `wrangler.jsonc`, build with `LAUNCH=1` again, deploy, and check
    that karniktochi.kalekcho.workers.dev no longer answers.
18. **[You]** Open the shop on your phone and place one last test order. Then cancel it.

## D. In the first days

19. **[You]** Google Search Console: add karniktochi.com and submit `https://karniktochi.com/sitemap.xml`.
20. **[You]** Cloudflare → SSL/TLS → Edge Certificates: decide about HSTS once everything has run well for a week or two. It is hard to undo.
21. **[You]** If robots.txt ever shows rules you don't recognise: AI Crawl Control → turn off the managed robots.txt.

## If something goes wrong

- **The new version is broken:** ask Claude to roll back: `npx wrangler rollback --name karniktochi`. Orders are in the database
  and are not affected. Rolling back past step 10 doesn't help: the old site can't read the new database.
- **Data was damaged:** D1 keeps 30 days of history on the paid plan (`npx wrangler d1 time-travel info karniktochi`). Ask before
  restoring: orders placed since then would be lost.
- **From now on every deploy needs `LAUNCH=1`.** Without it the shop is hidden from search engines again and demo products
  that aren't archived come back.
