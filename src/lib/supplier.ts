// The check of the suppliers' pages (SUPPLIERS below; for nojovete.bg, its list of products). Cron triggers call checkSupplier() for each of them (the owner chose
// every 12 hours) and it reads the products' pages, the longest unread first.
//
// All goods come from the suppliers for now, so what they have is what we have (the owner's rule, 2026-12-25):
// - sold out or removed there: our stock is 0 until it is back;
// - a sold product goes back on sale at the next check, if they still have it;
// - the delivery time in the summary follows theirs;
// - our price follows their price before discount, unless the owner set another one; a jump over 30% waits for a yes.
// A stock of 0 typed by the owner stays 0. A page that can't be read or understood changes nothing. No Astro imports.
import { splitDeliveryNote } from './catalog';

export type Supplier = {
  name: string;
  host: string;
  /** Whether each product's page is read, or the whole list of products at once (by the number in the address). */
  list?: (get: typeof fetch) => Promise<Map<string, Reading>>;
};
export const GAMA_ELIT: Supplier = { name: 'Gama Elit', host: 'gamaelit.bg' };
/** Its pages refuse automated visits, so its products come from the address its own pages load them from (DECISIONS 2026-12-26). */
export const NOJOVETE: Supplier = { name: 'nojovete.bg', host: 'nojovete.bg', list: readNojoveteList };
export const SUPPLIERS = [GAMA_ELIT, NOJOVETE];
export const supplierOf = (url: string) => (URL.canParse(url) ? SUPPLIERS.find((s) => new URL(url).hostname.replace(/^www\./, '') === s.host) : undefined);

/** After this many unreadable pages in a row their site is down or blocks us: the rest waits for the next check. */
export const GIVE_UP_AFTER = 12;
const TIMEOUT_MS = 15_000;
const USER_AGENT = 'Mozilla/5.0 (compatible; StockCheck/1.0)';
/** Pages of Gama Elit read at the same time. */
const LANES = 3;
/** The page must be missing this many checks in a row before the product counts as removed. */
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

const NOJOVETE_LIST = 'https://core.expozy.com/api/products?lang=bg&currency=EUR&limit=100&page=';
/** The key of their shop, written in each of its public pages. */
const NOJOVETE_KEY = 'RTQ9fEjI9k9CZIfTzR';
const NOJOVETE_PAUSE_MS = 2_000;
type NojoveteList = {
  pagination: { total_results: number; total_pages: number };
  result: { id: number; title: string; variations: { price: number | string; currency: string }[] }[];
};

/** All products of nojovete.bg by number. Sold out is written in the name (ИЗЧЕРПАН); the price is the one before discount. Throws unless the whole list was read. */
export async function readNojoveteList(get: typeof fetch, pauseMs = NOJOVETE_PAUSE_MS): Promise<Map<string, Reading>> {
  const products = new Map<string, Reading>();
  let pages = 1;
  let total = 0;
  for (let page = 1; page <= pages; page++) {
    if (page > 1) await new Promise((done) => setTimeout(done, pauseMs));
    const res = await get(NOJOVETE_LIST + page, {
      headers: { 'User-Agent': USER_AGENT, 'Content-Type': 'application/json', authentication: `basic ${NOJOVETE_KEY}` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`nojovete.bg's list answered ${res.status}`);
    const { pagination, result } = await res.json<NojoveteList>();
    pages = pagination.total_pages;
    total = pagination.total_results;
    if (!(pages <= 100)) throw new Error('nojovete.bg’s list looks different');
    for (const p of result) {
      const [only, ...others] = p.variations;
      const cents = only && !others.length && only.currency === '€' ? Math.round(Number(only.price) * 100) : 0;
      products.set(String(p.id), { state: /изчерпан/i.test(p.title) ? 'out' : 'in', days: null, priceCents: cents > 0 ? cents : null });
    }
  }
  // Products missing from a half-read list would count as removed.
  if (!products.size || products.size < total) throw new Error(`nojovete.bg's list has ${products.size} of ${total} products`);
  return products;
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

/**
 * Reads the pages of a supplier's products, the longest unread first. Returns those whose pages changed on our site, for
 * purging the cache, and whether it gave up because their site can't be read.
 */
export async function checkSupplier(db: D1Database, get: typeof fetch = fetch, supplier = GAMA_ELIT): Promise<{ changed: Changed[]; gaveUp: boolean }> {
  // Before our stock is read, so an order placed meanwhile isn't overwritten.
  let list: Map<string, Reading> | undefined;
  try {
    list = await supplier.list?.(get);
  } catch (e) {
    console.error(`Supplier check stopped: the list of ${supplier.name} can’t be read.`, e);
    return { changed: [], gaveUp: true };
  }
  const all = await db.prepare(`${COLUMNS} ORDER BY l.checked_at`).all<Link>();
  // An address of no known shop is read as Gama Elit's.
  const results = all.results.filter((l) => (supplierOf(l.url) ?? GAMA_ELIT) === supplier);
  const changed: Changed[] = [];
  const queue = results.values();
  let unread = 0;
  const lane = async () => {
    for (const link of queue) {
      if (unread >= GIVE_UP_AFTER) return;
      // One product's trouble must not stop the others.
      try {
        const done = await checkOne(db, link, get, list);
        unread = done.read ? 0 : unread + 1;
        if (done.changed) changed.push({ id: link.id, category: link.category });
      } catch (e) {
        console.error('Supplier check failed:', link.id, e);
      }
    }
  };
  await Promise.all(Array.from({ length: LANES }, lane));
  const gaveUp = unread >= GIVE_UP_AFTER;
  if (gaveUp) console.error(`Supplier check stopped: the pages of ${supplier.name} can’t be read.`);
  return { changed, gaveUp };
}

async function checkOne(db: D1Database, link: Link, get: typeof fetch, list?: Map<string, Reading>): Promise<{ read: boolean; changed: boolean }> {
  let status = 0;
  let reading: Reading | null = null;
  let gone = false;
  if (list) {
    const number = /\/product\/(\d+)-/.exec(link.url)?.[1];
    reading = (number && list.get(number)) || null;
    gone = !!number && !reading;
  } else try {
    const res = await get(link.url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    status = res.status;
    if (res.ok) reading = readSupplierPage(await res.text());
    else await res.body?.cancel();
  } catch (e) {
    console.error('Supplier page not read:', link.url, e);
  }
  const NOW = "strftime('%Y-%m-%dT%H:%M:%SZ', 'now')";
  const log = (message: string) => db.prepare('INSERT INTO supplier_changes (product_id, message) VALUES (?, ?)').bind(link.id, message);

  const notFound = gone || status === 404 || status === 410;
  const missing = notFound ? link.missing + 1 : 0;
  // A sold product whose page can't be read stays sold out until the next check.
  if (!reading && !(missing >= MISSING_LIMIT)) {
    const failures = notFound ? 0 : link.failures + 1;
    await db.batch([
      db.prepare(`UPDATE supplier_links SET checked_at = ${NOW}, failures = ?, missing = ? WHERE product_id = ?`).bind(failures, missing, link.id),
      ...(failures === FAILURE_LIMIT ? [log('The supplier’s page can’t be read any more. Nothing was changed; please look at it.')] : []),
    ]);
    return { read: notFound, changed: false };
  }

  const state = reading?.state ?? 'gone';
  const days = reading?.days ?? null;
  const price = reading?.priceCents ?? link.price_cents;
  // A product they still sell should show its price; without one, ours can't follow it.
  const noPrice = !none(state) && !reading?.priceCents;
  const writes = [
    db
      .prepare(`UPDATE supplier_links SET checked_at = ${NOW}, state = ?, days = ?, price_cents = ?, failures = 0, no_price = CASE WHEN ? THEN no_price + 1 ELSE 0 END, missing = ?, orders_seen = MAX(orders_seen, ?) WHERE product_id = ?`)
      .bind(state, days, price, noPrice ? 1 : 0, missing, link.sold ?? 0, link.id),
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
  return { read: true, changed };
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
  total: number; delayed: number; none: number; last: string | null;
  changes: { id: string; name: string; url: string; message: string; at: string }[];
  waiting: { id: string; name: string; url: string; ours: number; theirs: number }[];
};
export async function supplierOverview(db: D1Database): Promise<SupplierOverview> {
  const [counts, changes, waiting] = await db.batch([
    db.prepare(
      `SELECT COUNT(*) AS total, COALESCE(SUM(state = 'delayed'), 0) AS delayed, COALESCE(SUM(state IN ('out', 'gone')), 0) AS none,
         MAX(checked_at) AS last FROM supplier_links`,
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
