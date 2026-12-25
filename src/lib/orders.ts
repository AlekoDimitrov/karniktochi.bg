// Orders and live stock in Cloudflare D1. No Astro imports here, so tests can run it against a plain D1.
// Stock and order items are keyed by variant id (see migrations/0002_products.sql).
//
// Stock rule: an order holds its items while its status is in HOLDING_STATUSES. Moving it to
// cancelled/refused puts the items back; moving it out of those again takes them again.
// Overselling is impossible: the stock table has CHECK (quantity >= 0), so a batch that would go
// below zero fails and D1 rolls back the whole batch.

export const ORDER_STATUSES = ['new', 'confirmed', 'shipped', 'delivered', 'cancelled', 'refused'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

const RELEASED_STATUSES: readonly OrderStatus[] = ['cancelled', 'refused'];
export const holdsStock = (s: OrderStatus) => !RELEASED_STATUSES.includes(s);

export type DeliveryMethod = 'office' | 'address';
export type PaymentMethod = 'cod' | 'bank_transfer';

export type NewOrder = {
  customerName: string;
  phone: string;
  email: string | null;
  city: string;
  deliveryMethod: DeliveryMethod;
  deliveryDetails: string;
  customerNote: string;
  paymentMethod: PaymentMethod;
  /** The shop pays the courier (src/lib/shipping.ts). */
  freeShipping?: boolean;
  items: OrderItem[];
};

/** `name` and `optionLabel` are snapshots taken when the order was placed (e.g. "Дължина: 210 мм", or ''). */
export type OrderItem = {
  variantId: string;
  productId: string;
  name: string;
  optionLabel: string;
  unitPriceCents: number;
  quantity: number;
};

/** How an item is named in emails, the admin and the thank-you page. */
export const itemTitle = (i: Pick<OrderItem, 'name' | 'optionLabel'>) => (i.optionLabel ? `${i.name} (${i.optionLabel})` : i.name);

export type Order = Omit<NewOrder, 'items' | 'freeShipping'> & {
  freeShipping: boolean;
  id: number;
  publicId: string;
  reference: string;
  status: OrderStatus;
  totalCents: number;
  internalNote: string;
  createdAt: string;
  updatedAt: string;
  items: OrderItem[];
};

/** Thrown when there isn't enough stock. `variantIds` lists the items that are short. */
export class OutOfStockError extends Error {
  constructor(public variantIds: string[]) {
    super(`Not enough stock for: ${variantIds.join(', ')}`);
  }
}

/** Thrown when the order changed status in the meantime (e.g. two admin tabs). */
export class StatusConflictError extends Error {}

/** Thrown when the internal note changed in the meantime. */
export class NoteConflictError extends Error {}

/** Human-readable order number, used on the phone, in emails and as the bank transfer reference. */
export const orderReference = (id: number) => `KT-${String(id).padStart(5, '0')}`;

const isConstraint = (e: unknown, name: string) => String((e as Error)?.message ?? e).includes(name);

function randomId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Inserts the order and reserves its stock in one transaction.
 * `initialStock` gives the starting stock for variants that have no stock row yet (variants created
 * through the catalog always have one). `publicId` is the checkout's order key: it is UNIQUE, so the same checkout
 * can't be saved twice.
 */
export async function insertOrder(
  db: D1Database,
  order: NewOrder,
  initialStock: Record<string, number>,
  publicId = randomId(),
): Promise<{ id: number; publicId: string; reference: string; totalCents: number }> {
  const totalCents = order.items.reduce((sum, i) => sum + i.unitPriceCents * i.quantity, 0);

  const stmts: D1PreparedStatement[] = [];
  for (const item of order.items) {
    stmts.push(
      db
        .prepare('INSERT INTO stock (variant_id, quantity) VALUES (?, ?) ON CONFLICT (variant_id) DO NOTHING')
        .bind(item.variantId, initialStock[item.variantId] ?? 0),
      db.prepare('UPDATE stock SET quantity = quantity - ? WHERE variant_id = ?').bind(item.quantity, item.variantId),
    );
  }
  const insertOrderStmt = db
    .prepare(
      `INSERT INTO orders (public_id, customer_name, phone, email, city, delivery_method, delivery_details,
         customer_note, payment_method, total_cents, free_shipping)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
    )
    .bind(
      publicId,
      order.customerName,
      order.phone,
      order.email,
      order.city,
      order.deliveryMethod,
      order.deliveryDetails,
      order.customerNote,
      order.paymentMethod,
      totalCents,
      order.freeShipping ? 1 : 0,
    );
  stmts.push(insertOrderStmt);
  for (const item of order.items) {
    stmts.push(
      db
        .prepare(
          `INSERT INTO order_items (order_id, variant_id, product_id, name, option_label, unit_price_cents, quantity)
           VALUES ((SELECT id FROM orders WHERE public_id = ?), ?, ?, ?, ?, ?, ?)`,
        )
        .bind(publicId, item.variantId, item.productId, item.name, item.optionLabel, item.unitPriceCents, item.quantity),
    );
  }

  let results: D1Result[];
  try {
    results = await db.batch(stmts);
  } catch (e) {
    if (isConstraint(e, 'stock_nonnegative')) throw new OutOfStockError(await shortItems(db, order.items, initialStock));
    throw e;
  }
  const id = (results[order.items.length * 2] as D1Result<{ id: number }>).results[0].id;
  return { id, publicId, reference: orderReference(id), totalCents };
}

async function shortItems(db: D1Database, items: { variantId: string; quantity: number }[], initialStock: Record<string, number>) {
  const levels = await getStockLevels(db, initialStock);
  return items.filter((i) => (levels[i.variantId] ?? 0) < i.quantity).map((i) => i.variantId);
}

/**
 * Changes an order's status and moves stock if the order starts or stops holding it.
 * `expected` is the status the caller saw; if it changed meanwhile, nothing happens and StatusConflictError is thrown.
 */
export async function changeStatus(db: D1Database, id: number, expected: OrderStatus, next: OrderStatus) {
  if (expected === next) return;
  const items = await db
    .prepare('SELECT variant_id, quantity FROM order_items WHERE order_id = ?')
    .bind(id)
    .all<{ variant_id: string; quantity: number }>();

  // If the status is no longer `expected`, this writes an invalid status, which fails the valid_status
  // CHECK and rolls back the whole batch, including the stock changes after it.
  const stmts = [
    db
      .prepare(
        `UPDATE orders SET status = CASE WHEN status = ? THEN ? ELSE 'conflict' END,
           updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
         WHERE id = ?`,
      )
      .bind(expected, next, id),
  ];
  const delta = holdsStock(expected) === holdsStock(next) ? 0 : holdsStock(next) ? -1 : 1;
  if (delta !== 0) {
    for (const item of items.results) {
      // Taking stock for a variant without a stock row: the row starts at 0, so the batch fails as out of stock
      // instead of reopening the order without reserving anything.
      if (delta < 0) stmts.push(db.prepare('INSERT INTO stock (variant_id, quantity) VALUES (?, 0) ON CONFLICT (variant_id) DO NOTHING').bind(item.variant_id));
      // A cancelled order doesn't bring back what the supplier no longer has; the supplier check does, once they have it.
      const available = delta > 0 ? ` AND NOT EXISTS (SELECT 1 FROM variants v JOIN supplier_links l ON l.product_id = v.product_id
          WHERE v.id = stock.variant_id AND l.state IN ('out', 'gone'))` : '';
      stmts.push(
        db.prepare(`UPDATE stock SET quantity = quantity + ? WHERE variant_id = ?${available}`).bind(delta * item.quantity, item.variant_id),
      );
    }
  }

  let results: D1Result[];
  try {
    results = await db.batch(stmts);
  } catch (e) {
    if (isConstraint(e, 'valid_status')) throw new StatusConflictError(`Order ${id} is no longer "${expected}"`);
    if (isConstraint(e, 'stock_nonnegative')) {
      throw new OutOfStockError(
        await shortItems(db, items.results.map((i) => ({ variantId: i.variant_id, quantity: i.quantity })), {}),
      );
    }
    throw e;
  }
  if (results[0].meta.changes === 0) throw new Error(`Order ${id} not found`);
}

/**
 * Saves the admin's form for one order: status and internal note, each only if the form changed it. `expected` and
 * `noteWas` are what the form showed; if either is no longer so, the matching conflict error is thrown.
 */
export async function saveOrderForm(
  db: D1Database,
  id: number,
  form: { expected: OrderStatus; next: OrderStatus; note: string; noteWas: string },
) {
  // Browsers send line breaks in form fields as CRLF.
  const lf = (s: string) => s.replace(/\r\n/g, '\n');
  const note = lf(form.note);
  const stored = (await db.prepare('SELECT internal_note AS n FROM orders WHERE id = ?').bind(id).first<string>('n')) ?? '';
  const noteChanged = note !== lf(form.noteWas) && note !== lf(stored);
  if (noteChanged && lf(stored) !== lf(form.noteWas)) throw new NoteConflictError();
  await changeStatus(db, id, form.expected, form.next);
  if (!noteChanged) return;
  const saved = await db
    .prepare(`UPDATE orders SET internal_note = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ? AND internal_note = ?`)
    .bind(note, id, stored)
    .run();
  if (saved.meta.changes === 0) throw new NoteConflictError();
}

export async function setInternalNote(db: D1Database, id: number, note: string) {
  await db
    .prepare(`UPDATE orders SET internal_note = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?`)
    .bind(note, id)
    .run();
}

type OrderRow = {
  id: number;
  public_id: string;
  status: OrderStatus;
  customer_name: string;
  phone: string;
  email: string | null;
  city: string;
  delivery_method: DeliveryMethod;
  delivery_details: string;
  customer_note: string;
  payment_method: PaymentMethod;
  total_cents: number;
  free_shipping: number;
  internal_note: string;
  created_at: string;
  updated_at: string;
};

type ItemRow = {
  order_id: number;
  variant_id: string;
  product_id: string | null;
  name: string;
  option_label: string;
  unit_price_cents: number;
  quantity: number;
};

const toOrder = (r: OrderRow, items: ItemRow[]): Order => ({
  id: r.id,
  publicId: r.public_id,
  reference: orderReference(r.id),
  status: r.status,
  customerName: r.customer_name,
  phone: r.phone,
  email: r.email,
  city: r.city,
  deliveryMethod: r.delivery_method,
  deliveryDetails: r.delivery_details,
  customerNote: r.customer_note,
  paymentMethod: r.payment_method,
  totalCents: r.total_cents,
  freeShipping: r.free_shipping === 1,
  internalNote: r.internal_note,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  items: items
    .filter((i) => i.order_id === r.id)
    .map((i) => ({
      variantId: i.variant_id,
      productId: i.product_id ?? i.variant_id,
      name: i.name,
      optionLabel: i.option_label,
      unitPriceCents: i.unit_price_cents,
      quantity: i.quantity,
    })),
});

/** Orders per page in the admin. */
export const ORDERS_PAGE_SIZE = 50;

/** Newest first, skipping `offset` orders. Pass a status to filter. Also returns how many orders match. */
async function selectOrders(db: D1Database, status: OrderStatus | undefined, limit: number, offset: number) {
  const where = status ? 'WHERE status = ?' : '';
  const filter = status ? [status] : [];
  const page = `SELECT id FROM orders ${where} ORDER BY id DESC LIMIT ? OFFSET ?`;
  // Items come through the same selection as a subquery: binding every order id would pass D1's limit of
  // 100 bound parameters.
  const [count, orders, items] = await db.batch([
    db.prepare(`SELECT COUNT(*) AS n FROM orders ${where}`).bind(...filter),
    db.prepare(`SELECT * FROM orders WHERE id IN (${page}) ORDER BY id DESC`).bind(...filter, limit, offset),
    db.prepare(`SELECT * FROM order_items WHERE order_id IN (${page})`).bind(...filter, limit, offset),
  ]);
  const total = (count.results[0] as { n: number }).n;
  const list = (orders.results as OrderRow[]).map((o) => toOrder(o, items.results as ItemRow[]));
  return { total, orders: list };
}

/** Newest first. Pass a status to filter. */
export async function listOrders(db: D1Database, status?: OrderStatus, limit = 200): Promise<Order[]> {
  return (await selectOrders(db, status, limit, 0)).orders;
}

export type OrdersPage = { orders: Order[]; total: number; page: number; pages: number };

/**
 * One admin page of orders (ORDERS_PAGE_SIZE per page), newest first, with the total for the pager.
 * A page past the last one comes back empty; `pages` is at least 1.
 */
export async function listOrdersPage(db: D1Database, { status, page = 1 }: { status?: OrderStatus; page?: number }): Promise<OrdersPage> {
  const { total, orders } = await selectOrders(db, status, ORDERS_PAGE_SIZE, (page - 1) * ORDERS_PAGE_SIZE);
  return { orders, total, page, pages: Math.max(1, Math.ceil(total / ORDERS_PAGE_SIZE)) };
}

/** How many orders have this status (uses the (status, created_at) index). */
export async function countOrders(db: D1Database, status: OrderStatus): Promise<number> {
  return (await db.prepare('SELECT COUNT(*) AS n FROM orders WHERE status = ?').bind(status).first<number>('n')) ?? 0;
}

async function getOrderWhere(db: D1Database, column: 'id' | 'public_id', value: number | string) {
  const row = await db.prepare(`SELECT * FROM orders WHERE ${column} = ?`).bind(value).first<OrderRow>();
  if (!row) return null;
  const items = await db.prepare('SELECT * FROM order_items WHERE order_id = ?').bind(row.id).all<ItemRow>();
  return toOrder(row, items.results);
}

export const getOrder = (db: D1Database, id: number) => getOrderWhere(db, 'id', id);
export const getOrderByPublicId = (db: D1Database, publicId: string) => getOrderWhere(db, 'public_id', publicId);

/** How many orders with this email address were placed in the last 24 hours (looks at the newest 200 orders only). */
export async function recentOrdersByEmail(db: D1Database, email: string): Promise<number> {
  return (
    (await db
      .prepare(
        `SELECT COUNT(*) AS n FROM (SELECT email, created_at FROM orders ORDER BY id DESC LIMIT 200)
         WHERE lower(email) = lower(?) AND created_at > strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-1 day')`,
      )
      .bind(email)
      .first<number>('n')) ?? 0
  );
}

/** Live stock per variant: the stock row if there is one, else the starting stock in `initialStock`. */
export async function getStockLevels(db: D1Database, initialStock: Record<string, number>) {
  const rows = await db.prepare('SELECT variant_id, quantity FROM stock').all<{ variant_id: string; quantity: number }>();
  const levels = { ...initialStock };
  for (const r of rows.results) levels[r.variant_id] = r.quantity;
  return levels;
}

/** Highest stock count the admin accepts for one variant. */
export const MAX_STOCK = 100000;

/** A stock count typed in the admin: a whole number from 0 to MAX_STOCK, else null (nothing is saved). */
export function parseStockQuantity(value: unknown): number | null {
  if (typeof value !== 'string' || !/^\s*\d{1,6}\s*$/.test(value)) return null;
  const n = Number(value);
  return n <= MAX_STOCK ? n : null;
}
