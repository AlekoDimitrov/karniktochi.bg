// The daily check of the supplier's pages (gamaelit.bg). A cron trigger calls checkSupplier() every 10 minutes and it
// reads a few pages each time, so every product is read once a day without a burst on their site or on our CPU limit.
//
// All goods come from the supplier for now, so what it has is what we have (the owner's rule, 2026-12-25):
// - sold out or removed there: our stock is 0 until it is back;
// - after a sale the page is read again within minutes, and the product goes back on sale only if they still have it;
// - the delivery time in the summary follows theirs;
// - our price follows their price before discount, unless the owner set another one; a jump over 30% waits for a yes.
// A stock of 0 typed by the owner stays 0. A page that can't be read or understood changes nothing. No Astro imports.
import { splitDeliveryNote } from './catalog';

const ROUNDS_PER_DAY = 140; // a little under the 144 runs of a day
const AGAIN_AFTER_H = 23;
const TIMEOUT_MS = 10_000;
/** The page must be missing this many checks in a row (days, or minutes for one just sold) before the product counts as removed. */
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
  failures: number; missing: number; pending_price_cents: number | null;
  /** Our price, or null when the product has several sizes. */
  ours: number | null;
  stock: number;
  /** The newest order of the product that hasn't been followed by a look at the page yet. */
  sold: number | null;
};
export type Changed = { id: string; category: string };
/** A price change of more than this part of ours waits for the owner. */
export const BIG_JUMP = 0.3;
const euro = (cents: number) => `€${(cents / 100).toFixed(2)}`;
export const supplierSays = (state: string, days: number | null) =>
  ({ '': 'not checked yet', in: 'in stock', delayed: `delivery up to ${days} working days`, out: 'out of stock', gone: 'removed from the supplier’s site' })[state] ?? state;
const none = (state: string) => state === 'out' || state === 'gone';

const SIZES = "(SELECT id FROM variants WHERE product_id = l.product_id AND status = 'active')";
const COLUMNS = `SELECT p.id, p.category, p.summary, l.url, l.state, l.days, l.price_cents, l.failures, l.missing, l.pending_price_cents,
    (SELECT CASE WHEN COUNT(*) = 1 THEN MAX(price_cents) END FROM variants WHERE product_id = l.product_id AND status = 'active') AS ours,
    (SELECT COALESCE(SUM(quantity), 0) FROM stock WHERE variant_id IN ${SIZES}) AS stock,
    (SELECT MAX(o.id) FROM order_items oi JOIN orders o ON o.id = oi.order_id
      WHERE oi.product_id = l.product_id AND o.id > l.orders_seen AND o.status NOT IN ('cancelled', 'refused')) AS sold
  FROM supplier_links l JOIN products p ON p.id = l.product_id WHERE p.status != 'archived'`;

/** Reads the products whose turn it is. Returns those whose pages changed on our site, for purging the cache. */
export async function checkSupplier(db: D1Database, get: typeof fetch = fetch): Promise<Changed[]> {
  const [urgent, daily] = await db.batch<Link>([
    // Just sold, or on sale again (a cancelled order gave its piece back) although the supplier has none.
    db.prepare(`SELECT * FROM (${COLUMNS} ORDER BY l.checked_at) WHERE sold IS NOT NULL OR (state IN ('out', 'gone') AND stock > 0) LIMIT 4`),
    db.prepare(
      `${COLUMNS} AND (l.checked_at IS NULL OR l.checked_at < strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-${AGAIN_AFTER_H} hours'))
       ORDER BY l.checked_at LIMIT (SELECT (COUNT(*) + ${ROUNDS_PER_DAY - 1}) / ${ROUNDS_PER_DAY} FROM supplier_links)`,
    ),
  ]);
  const links = new Map([...urgent.results, ...daily.results].map((l) => [l.id, l]));
  const changed: Changed[] = [];
  for (const link of links.values()) {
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
  // A sold product whose page can't be read stays sold out and is tried again on the next run.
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
      .prepare(`UPDATE supplier_links SET checked_at = ${NOW}, state = ?, days = ?, price_cents = ?, failures = 0, missing = ?, orders_seen = MAX(orders_seen, ?) WHERE product_id = ?`)
      .bind(state, days, price, missing, link.sold ?? 0, link.id),
  ];
  let changed = false;
  let effect = '';

  // Stock. The first size gets what is put back, and only while there is none.
  const ourSizes = '(SELECT id FROM variants WHERE product_id = ?1)';
  const putBack = (quantity: string) =>
    db
      .prepare(
        `UPDATE stock SET quantity = ${quantity}
         WHERE variant_id = (SELECT id FROM variants WHERE product_id = ?1 AND status = 'active' ORDER BY position LIMIT 1)
           AND NOT EXISTS (SELECT 1 FROM stock WHERE quantity > 0 AND variant_id IN ${ourSizes})`,
      )
      .bind(link.id);
  if (none(state)) {
    // A piece just sold counts as one to put back later; a 0 that the owner typed doesn't.
    if (!none(link.state)) {
      writes.push(db.prepare('UPDATE supplier_links SET paused_stock = ? WHERE product_id = ?').bind(Math.max(link.stock, link.sold ? 1 : 0), link.id));
      effect = ' Now sold out on your site.';
    } else if (link.stock > 0) writes.push(log(`Still ${supplierSays(state, days)}. Set to sold out on your site again.`));
    if (link.stock > 0) {
      changed = true;
      writes.push(db.prepare(`UPDATE stock SET quantity = 0 WHERE variant_id IN ${ourSizes}`).bind(link.id));
    }
  } else if (none(link.state)) {
    changed = true;
    effect = ' Back on sale on your site.';
    writes.push(
      putBack(`COALESCE((SELECT paused_stock FROM supplier_links WHERE product_id = ?1), 0)`),
      db.prepare('UPDATE supplier_links SET paused_stock = NULL WHERE product_id = ?').bind(link.id),
    );
  } else if (link.sold && link.stock === 0) {
    changed = true;
    writes.push(putBack('1'), log(`You sold one. The supplier still has it (${supplierSays(state, days)}), so it is back on sale.`));
  }

  // Delivery time, when theirs changed.
  const moved = state !== link.state || days !== link.days;
  if (moved && !none(state)) {
    const { text, note } = splitDeliveryNote(link.summary);
    const wanted = state === 'delayed' ? `Доставка до ${days} работни дни` : '';
    if (note !== wanted) {
      changed = true;
      effect += wanted ? ' The longer delivery time was added to your site.' : ' The longer delivery time was removed from your site.';
      writes.push(
        db
          .prepare(`UPDATE products SET summary = ?, updated_at = ${NOW} WHERE id = ? AND summary = ?`)
          .bind([text, wanted && `${wanted}.`].filter(Boolean).join(' '), link.id, link.summary),
      );
    }
  }
  if (moved && (link.state || effect)) writes.push(log(`${link.state ? `${supplierSays(link.state, link.days)} → ` : ''}${supplierSays(state, days)}.${effect}`));

  // Price, when theirs changed.
  if (link.price_cents && price && price !== link.price_cents) {
    const from = `Supplier’s price: ${euro(link.price_cents)} → ${euro(price)}.`;
    const pending = (cents: number | null) => db.prepare('UPDATE supplier_links SET pending_price_cents = ? WHERE product_id = ?').bind(cents, link.id);
    const { ours } = link;
    if (ours === null || (ours !== link.price_cents && link.pending_price_cents === null)) {
      writes.push(log(`${from} ${ours === null ? 'The product has several sizes, so please set the prices yourself.' : `You set your own price (${euro(ours)}), so it stays.`}`));
    } else if (Math.abs(price - ours) > ours * BIG_JUMP) {
      writes.push(pending(price), log(`${from} A big change, so your price (${euro(ours)}) waits for your approval.`));
    } else {
      changed = true;
      writes.push(pending(null), ...setPrice(db, link.id, price, ours), log(`${from} Your price is now ${euro(price)}.`));
    }
  }
  await db.batch(writes);
  return changed;
}

/** Sets the price of a product with one size, if it is still what we read. */
const setPrice = (db: D1Database, id: string, cents: number, was: number) => [
  db.prepare("UPDATE variants SET price_cents = ? WHERE product_id = ? AND status = 'active' AND price_cents = ?").bind(cents, id, was),
  // So a product form opened before this can't save the old price over it.
  db.prepare("UPDATE products SET updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?").bind(id),
];

/** The owner's answer to a big price change. `cents` is the price that was on the page; false if it changed since. */
export async function answerPrice(db: D1Database, id: string, cents: number, accept: boolean): Promise<Changed | null> {
  const row = await db
    .prepare(
      `SELECT p.id, p.category, (SELECT CASE WHEN COUNT(*) = 1 THEN MAX(price_cents) END FROM variants WHERE product_id = p.id AND status = 'active') AS ours
       FROM supplier_links l JOIN products p ON p.id = l.product_id WHERE l.product_id = ? AND l.pending_price_cents = ?`,
    )
    .bind(id, cents)
    .first<Changed & { ours: number | null }>();
  if (!row || row.ours === null) return null;
  await db.batch([
    db.prepare('UPDATE supplier_links SET pending_price_cents = NULL WHERE product_id = ?').bind(id),
    ...(accept ? setPrice(db, id, cents, row.ours) : []),
    db
      .prepare('INSERT INTO supplier_changes (product_id, message) VALUES (?, ?)')
      .bind(id, accept ? `You approved the new price: ${euro(row.ours)} → ${euro(cents)}.` : `You kept your price (${euro(row.ours)}). It no longer follows the supplier’s.`),
  ]);
  return { id: row.id, category: row.category };
}

/** The supplier's page and last answer for these products, for the orders list. */
export async function supplierStatus(db: D1Database, ids: string[]) {
  if (!ids.length) return new Map<string, { url: string; state: string; days: number | null; at: string | null }>();
  const { results } = await db
    .prepare('SELECT product_id AS id, url, state, days, checked_at AS at FROM supplier_links WHERE product_id IN (SELECT value FROM json_each(?))')
    .bind(JSON.stringify([...new Set(ids)]))
    .all<{ id: string; url: string; state: string; days: number | null; at: string | null }>();
  return new Map(results.map((r) => [r.id, r]));
}

export type SupplierOverview = {
  total: number; delayed: number; none: number; unread: number; last: string | null;
  changes: { id: string; name: string; url: string; message: string; at: string }[];
  waiting: { id: string; name: string; url: string; ours: number; theirs: number }[];
};
export async function supplierOverview(db: D1Database): Promise<SupplierOverview> {
  const [counts, changes, waiting] = await db.batch([
    db.prepare(
      `SELECT COUNT(*) AS total, COALESCE(SUM(state = 'delayed'), 0) AS delayed, COALESCE(SUM(state IN ('out', 'gone')), 0) AS none,
         COALESCE(SUM(failures >= ${FAILURE_LIMIT}), 0) AS unread, MAX(checked_at) AS last FROM supplier_links`,
    ),
    db.prepare(
      `SELECT p.id, p.name, l.url, c.message, c.created_at AS at FROM supplier_changes c JOIN products p ON p.id = c.product_id
       JOIN supplier_links l ON l.product_id = c.product_id ORDER BY c.id DESC LIMIT 100`,
    ),
    db.prepare(
      `SELECT p.id, p.name, l.url, l.pending_price_cents AS theirs, (SELECT MAX(price_cents) FROM variants WHERE product_id = p.id AND status = 'active') AS ours
       FROM supplier_links l JOIN products p ON p.id = l.product_id WHERE l.pending_price_cents IS NOT NULL ORDER BY p.name`,
    ),
  ]);
  return { ...(counts.results[0] as Omit<SupplierOverview, 'changes' | 'waiting'>), waiting: waiting.results as SupplierOverview['waiting'], changes: changes.results as SupplierOverview['changes'] };
}
