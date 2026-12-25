// The daily check of the supplier's pages (gamaelit.bg). A cron trigger calls checkSupplier() every 10 minutes and it
// reads a few pages each time, so every product is read once a day without a burst on their site or on our CPU limit.
//
// What it changes by itself, and only when the supplier's page changed since the last check, so the owner can always
// decide otherwise in the admin: the delivery time in the summary, and the stock (0 while the supplier has none).
// A new price is only reported. A page that can't be read or understood changes nothing. No Astro imports.
import { splitDeliveryNote } from './catalog';

const ROUNDS_PER_DAY = 140; // a little under the 144 runs of a day
const AGAIN_AFTER_H = 23;
const TIMEOUT_MS = 10_000;
/** The page must be missing this many days in a row before the product counts as removed. */
export const MISSING_LIMIT = 2;
/** After this many unreadable checks in a row the admin says so. */
export const FAILURE_LIMIT = 3;

export type Reading = { state: 'in' | 'delayed' | 'out'; days: number | null; priceCents: number | null };

/** Reads the availability and the price before discount from a product page, or null if it isn't one we understand. */
export function readSupplierPage(html: string): Reading | null {
  const stock = /<li class="product-stock[^"]*">([\s\S]{0,300}?)<\/li>/.exec(html);
  if (!stock) return null;
  const text = stock[1].replace(/<[^>]+>/g, ' ').replace(/^\s*Наличност:\s*/i, '').replace(/\s+/g, ' ').trim();
  const price = /<div class="product-price-old">\s*€\s*([\d.,]+)/.exec(html) ?? /<div class="product-price">\s*€\s*([\d.,]+)/.exec(html);
  // €1,234.56: commas separate thousands.
  const priceCents = price ? Math.round(Number(price[1].replaceAll(',', '')) * 100) || null : null;
  const delay = /Доставка до (\d{1,3}) работни дни/i.exec(text);
  if (delay) return { state: 'delayed', days: Number(delay[1]), priceCents };
  if (/^В наличност/i.test(text)) return { state: 'in', days: null, priceCents };
  if (/неналич|изчерпан|няма в наличност|не е в наличност|няма наличност|out of stock/i.test(text)) return { state: 'out', days: null, priceCents };
  return null;
}

type Link = {
  id: string; category: string; summary: string; url: string; state: string; days: number | null; price_cents: number | null;
  failures: number; missing: number; paused_stock: number | null;
};
export type Changed = { id: string; category: string };
const euro = (cents: number) => `€${(cents / 100).toFixed(2)}`;
const said = (state: string, days: number | null) =>
  ({ in: 'in stock', delayed: `delivery up to ${days} working days`, out: 'out of stock', gone: 'removed from the supplier’s site' })[state] ?? state;

/** Reads the products whose turn it is. Returns those whose pages changed on our site, for purging the cache. */
export async function checkSupplier(db: D1Database, get: typeof fetch = fetch): Promise<Changed[]> {
  const { results } = await db
    .prepare(
      `SELECT p.id, p.category, p.summary, l.url, l.state, l.days, l.price_cents, l.failures, l.missing, l.paused_stock
       FROM supplier_links l JOIN products p ON p.id = l.product_id
       WHERE p.status != 'archived' AND (l.checked_at IS NULL OR l.checked_at < strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-${AGAIN_AFTER_H} hours'))
       ORDER BY l.checked_at LIMIT (SELECT (COUNT(*) + ${ROUNDS_PER_DAY - 1}) / ${ROUNDS_PER_DAY} FROM supplier_links)`,
    )
    .all<Link>();
  const changed: Changed[] = [];
  for (const link of results) {
    // One product's trouble must not stop the others.
    try {
      if (await checkOne(db, link, get)) changed.push({ id: link.id, category: link.category });
    } catch (e) {
      console.error('Supplier check failed:', link.id, e);
    }
  }
  return changed;
}

async function checkOne(db: D1Database, link: Link, get: typeof fetch): Promise<boolean> {
  let status = 0;
  let reading: Reading | null = null;
  try {
    const res = await get(link.url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; StockCheck/1.0)' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    status = res.status;
    if (res.ok) reading = readSupplierPage(await res.text());
    else await res.body?.cancel();
  } catch (e) {
    console.error('Supplier page not read:', link.url, e);
  }
  const NOW = "strftime('%Y-%m-%dT%H:%M:%SZ', 'now')";
  const log = (message: string) => db.prepare('INSERT INTO supplier_changes (product_id, message) VALUES (?, ?)').bind(link.id, message);

  const notFound = status === 404 || status === 410;
  const missing = notFound ? link.missing + 1 : 0;
  if (!reading && !(missing >= MISSING_LIMIT)) {
    const failures = notFound ? 0 : link.failures + 1;
    await db.batch([
      db.prepare(`UPDATE supplier_links SET checked_at = ${NOW}, failures = ?, missing = ? WHERE product_id = ?`).bind(failures, missing, link.id),
      ...(failures === FAILURE_LIMIT ? [log('The supplier’s page can’t be read any more. Nothing was changed; please look at it.')] : []),
    ]);
    return false;
  }

  const state = reading?.state ?? 'gone';
  const days = reading?.days ?? null;
  const price = reading?.priceCents ?? link.price_cents;
  const writes = [
    db
      .prepare(`UPDATE supplier_links SET checked_at = ${NOW}, state = ?, days = ?, price_cents = ?, failures = 0, missing = ? WHERE product_id = ?`)
      .bind(state, days, price, missing, link.id),
  ];
  if (link.price_cents && price && price !== link.price_cents) {
    writes.push(log(`Supplier’s price: ${euro(link.price_cents)} → ${euro(price)}. Your price was not changed.`));
  }
  const moved = state !== link.state || days !== link.days;
  if (moved) {
    const none = (s: string) => s === 'out' || s === 'gone';
    let effect = '';
    if (none(state)) {
      if (!none(link.state)) {
        effect = ' Now sold out on your site.';
        const ours = '(SELECT id FROM variants WHERE product_id = ?1)';
        writes.push(
          db.prepare(`UPDATE supplier_links SET paused_stock = (SELECT SUM(quantity) FROM stock WHERE variant_id IN ${ours}) WHERE product_id = ?1`).bind(link.id),
          db.prepare(`UPDATE stock SET quantity = 0 WHERE variant_id IN ${ours}`).bind(link.id),
        );
      }
    } else {
      if (none(link.state)) {
        effect = ' Your stock from before was put back.';
        // Only while it is still 0: a number typed in the meantime is the owner's. The first size gets it.
        writes.push(
          db
            .prepare(
              `UPDATE stock SET quantity = COALESCE((SELECT paused_stock FROM supplier_links WHERE product_id = ?1), 0)
               WHERE variant_id = (SELECT id FROM variants WHERE product_id = ?1 AND status = 'active' ORDER BY position LIMIT 1)
                 AND NOT EXISTS (SELECT 1 FROM stock WHERE quantity > 0 AND variant_id IN (SELECT id FROM variants WHERE product_id = ?1))`,
            )
            .bind(link.id),
          db.prepare('UPDATE supplier_links SET paused_stock = NULL WHERE product_id = ?').bind(link.id),
        );
      }
      const { text, note } = splitDeliveryNote(link.summary);
      const wanted = state === 'delayed' ? `Доставка до ${days} работни дни` : '';
      if (note !== wanted) {
        effect += wanted ? ' The longer delivery time was added to your site.' : ' The longer delivery time was removed from your site.';
        writes.push(
          db
            .prepare(`UPDATE products SET summary = ?, updated_at = ${NOW} WHERE id = ? AND summary = ?`)
            .bind([text, wanted && `${wanted}.`].filter(Boolean).join(' '), link.id, link.summary),
        );
      }
    }
    if (link.state || effect) writes.push(log(`${link.state ? `${said(link.state, link.days)} → ` : ''}${said(state, days)}.${effect}`));
  }
  await db.batch(writes);
  return moved;
}

export type SupplierOverview = {
  total: number; delayed: number; none: number; unread: number; last: string | null;
  changes: { id: string; name: string; url: string; message: string; at: string }[];
};
export async function supplierOverview(db: D1Database): Promise<SupplierOverview> {
  const [counts, changes] = await db.batch([
    db.prepare(
      `SELECT COUNT(*) AS total, COALESCE(SUM(state = 'delayed'), 0) AS delayed, COALESCE(SUM(state IN ('out', 'gone')), 0) AS none,
         COALESCE(SUM(failures >= ${FAILURE_LIMIT}), 0) AS unread, MAX(checked_at) AS last FROM supplier_links`,
    ),
    db.prepare(
      `SELECT p.id, p.name, l.url, c.message, c.created_at AS at FROM supplier_changes c JOIN products p ON p.id = c.product_id
       JOIN supplier_links l ON l.product_id = c.product_id ORDER BY c.id DESC LIMIT 100`,
    ),
  ]);
  return { ...(counts.results[0] as Omit<SupplierOverview, 'changes'>), changes: changes.results as SupplierOverview['changes'] };
}
