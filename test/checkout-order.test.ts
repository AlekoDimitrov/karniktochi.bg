// Placing an order through createOrder(), with a real D1 and the Worker's settings replaced.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ env: {} as Record<string, unknown> }));
vi.mock('cloudflare:workers', () => ({ env: h.env }));

import { readFileSync } from 'node:fs';
import { addProduct, order, variantIds } from './catalog-fixtures';
import { freshDb } from './d1';
import { createOrder } from '../src/lib/checkout';
import { clientKey } from '../src/lib/client-key';
import { getOrder, insertOrder, NoteConflictError, saveOrderForm } from '../src/lib/orders';
import { BodyTooLargeError, readJson } from '../src/lib/read-json';
import { SECURITY_HEADERS } from '../src/lib/security-headers';

let db: D1Database;
let dispose: () => Promise<void>;
let knife: string;
let emails: { to: string[] }[];
let waiting: Promise<unknown>[];
beforeEach(async () => {
  ({ db, dispose } = await freshDb());
  [knife] = await variantIds(db, await addProduct(db, { name: 'Гюто' }, [{ optionValue: '210', sku: null, priceCents: 10000, stock: 10 }]));
  Object.assign(h.env, {
    DB: db,
    ENABLE_BANK_TRANSFER: 'false',
    EMAIL_FROM: 'orders@example.test',
    SHOP_NOTIFY_EMAIL: 'shop@example.test',
    RESEND_API_KEY: 'test',
    ORDER_LIMIT: { limit: async () => ({ success: true }) },
  });
  emails = [];
  waiting = [];
  vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
    emails.push(JSON.parse(init.body));
    return Response.json({});
  });
});
afterEach(async () => {
  // First let the background emails finish: they must never meet the real fetch.
  await Promise.allSettled(waiting);
  vi.unstubAllGlobals();
  return dispose();
});

const KEY = 'ab'.repeat(16);
const checkout = (over: object = {}) => ({
  name: 'Иван', phone: '0888123456', email: 'ivan@example.test', city: 'София', deliveryMethod: 'office', office: 'Еконт',
  paymentMethod: 'cod', key: KEY, total: 10000, items: [{ id: knife, qty: 1 }], ...over,
});
const place = (over: object = {}, ip: string | null = null) => createOrder(checkout(over), (p) => waiting.push(p), ip);
const orders = async () => (await db.prepare('SELECT COUNT(*) AS n FROM orders').first<number>('n'))!;
const stock = async () => (await db.prepare('SELECT quantity AS n FROM stock WHERE variant_id = ?').bind(knife).first<number>('n'))!;
const sent = async () => {
  await Promise.all(waiting);
  return emails.map((e) => e.to[0]);
};

describe('the same checkout sent again', () => {
  it('places one order and sends its emails once', async () => {
    const first = await place();
    const second = await place();
    expect(second).toEqual(first);
    expect([await orders(), await stock()]).toEqual([1, 9]);
    expect((await sent()).sort()).toEqual(['ivan@example.test', 'shop@example.test']);
  });

  it('places one order when both arrive at once, also for the last piece', async () => {
    await db.prepare('UPDATE stock SET quantity = 1 WHERE variant_id = ?').bind(knife).run();
    const results = await Promise.all([place(), place()]);
    expect(results.map((r) => r.ok)).toEqual([true, true]);
    expect([await orders(), await stock()]).toEqual([1, 0]);
    expect(await sent()).toHaveLength(2);
  });

  it('says when the saved order differs from what was sent the second time', async () => {
    await place();
    expect(await place({ city: 'Варна' })).toMatchObject({ ok: true, changed: 'details' });
    expect(await place({ items: [{ id: knife, qty: 2 }], total: 20000 })).toMatchObject({ ok: true, changed: 'items' });
    expect(await orders()).toBe(1);
  });

  it('reports success and sends the emails when the order was saved but the connection to D1 was lost', async () => {
    h.env.DB = new Proxy(db, {
      get(t, k) {
        if (k === 'batch') return async (s: D1PreparedStatement[]) => { await t.batch(s); throw new Error('D1_ERROR: Network connection lost.'); };
        const x = Reflect.get(t, k) as unknown;
        return typeof x === 'function' ? x.bind(t) : x;
      },
    });
    expect(await place()).toMatchObject({ ok: true, publicId: KEY });
    expect([await orders(), await stock()]).toEqual([1, 9]);
    expect(await sent()).toHaveLength(2);
  });

  it('places separate orders for separate checkouts', async () => {
    await place();
    await place({ key: 'cd'.repeat(16) });
    await place({ key: undefined });
    expect(await orders()).toBe(3);
  });
});

it('refuses an order whose total is no longer the one the customer saw', async () => {
  await db.prepare('UPDATE variants SET price_cents = 15000 WHERE id = ?').bind(knife).run();
  expect(await place()).toEqual({ ok: false, priceChanged: true });
  expect([await orders(), await stock()]).toEqual([0, 10]);
  expect(await place({ total: 15000 })).toMatchObject({ ok: true });
});

describe('limits against abuse', () => {
  it('refuses a visitor over the limit before anything else, and lets orders through if the limit is broken', async () => {
    const asked: unknown[] = [];
    h.env.ORDER_LIMIT = { limit: async (o: unknown) => { asked.push(o); return { success: false }; } };
    expect(await place({}, '203.0.113.7')).toEqual({ ok: false, tooManyRequests: true });
    expect(asked).toEqual([{ key: '203.0.113.7' }]);
    expect(await orders()).toBe(0);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    h.env.ORDER_LIMIT = { limit: async () => { throw new Error('down'); } };
    expect(await place()).toMatchObject({ ok: true });
  });

  it('is configured for production and staging, separately', () => {
    const ids = [...readFileSync('wrangler.jsonc', 'utf8').matchAll(/"name": "ORDER_LIMIT", "namespace_id": "(\d+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(2);
  });

  it('counts a whole IPv6 connection as one visitor', () => {
    expect(clientKey('2001:db8:1:2:aaaa::1')).toBe(clientKey('2001:0db8:1:2::5'));
    expect(clientKey('2001:db8::1')).toBe('2001:db8:0:0');
    expect(clientKey(null)).toBe('unknown');
  });

  it('emails one address at most 3 times a day, and the shop about every order', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    for (let i = 0; i < 5; i++) {
      await place({ key: String(i).repeat(32), email: i % 2 ? 'Ivan@example.test' : 'ivan@example.test' });
      await Promise.all(waiting);
    }
    const to = await sent();
    expect(to.filter((a) => a === 'shop@example.test')).toHaveLength(5);
    expect(to.filter((a) => a.toLowerCase() === 'ivan@example.test')).toHaveLength(3);
  });

  it('stops reading a request body over the limit, with or without Content-Length', async () => {
    const big = JSON.stringify({ x: 'я'.repeat(1000) });
    const stream = () => new Response(big).body!;
    const post = (body: BodyInit, headers = {}) => new Request('http://x/', { method: 'POST', body, headers, duplex: 'half' } as RequestInit);
    await expect(readJson(post(stream()), 1000)).rejects.toThrow(BodyTooLargeError);
    await expect(readJson(post('{}', { 'Content-Length': '99999' }), 1000)).rejects.toThrow(BodyTooLargeError);
    expect(await readJson(post(stream()), 5000)).toEqual(JSON.parse(big));
  });

  it('sends the same protective headers with static files as the Worker does', () => {
    const file = readFileSync('public/_headers', 'utf8');
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) expect(file).toContain(`  ${name}: ${value}\n`);
  });
});

describe('the internal note in two admin tabs', () => {
  const save = (id: number, form: Partial<Parameters<typeof saveOrderForm>[2]>) =>
    saveOrderForm(db, id, { expected: 'new', next: 'new', note: '', noteWas: '', ...form });

  it('survives a status change in a tab that never showed it', async () => {
    const { id } = await insertOrder(db, order([[knife, 1]]), {});
    await save(id, { note: 'Обади се петък' });
    await save(id, { next: 'confirmed' });
    expect(await getOrder(db, id)).toMatchObject({ status: 'confirmed', internalNote: 'Обади се петък' });
  });

  it('is not overwritten by another note, and the status stays too', async () => {
    const { id } = await insertOrder(db, order([[knife, 1]]), {});
    await save(id, { note: 'Първа' });
    await expect(save(id, { note: 'Втора', next: 'confirmed' })).rejects.toThrow(NoteConflictError);
    expect(await getOrder(db, id)).toMatchObject({ status: 'new', internalNote: 'Първа' });
    // Browsers send line breaks as CRLF; that alone is no change.
    await save(id, { noteWas: 'Първа', note: 'Ред 1\r\nРед 2' });
    await save(id, { noteWas: 'Ред 1\r\nРед 2', note: 'Ред 1\r\nРед 2\r\nРед 3' });
    expect((await getOrder(db, id))!.internalNote).toBe('Ред 1\nРед 2\nРед 3');
  });
});
