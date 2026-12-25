import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ env: {} as Record<string, unknown> }));
vi.mock('cloudflare:workers', () => ({ env: h.env }));

import { addProduct, variantIds } from './catalog-fixtures';
import { freshDb } from './d1';
import { createOrder } from '../src/lib/checkout';
import { customerEmail, ownerEmail } from '../src/lib/email';
import { getOrderByPublicId } from '../src/lib/orders';
import { isFreeShipping } from '../src/lib/shipping';

it('shipping is free only above the amount, and never when it is empty', () => {
  expect([11999, 12000, 12001].map((c) => isFreeShipping(c, '120'))).toEqual([false, false, true]);
  expect(isFreeShipping(1_000_000, '')).toBe(false);
});

describe('a placed order', () => {
  let db: D1Database;
  let dispose: () => Promise<void>;
  let ids: string[];
  let waiting: Promise<unknown>[];
  beforeEach(async () => {
    ({ db, dispose } = await freshDb());
    ids = await variantIds(
      db,
      await addProduct(db, { name: 'Гюто' }, [
        { optionValue: '210', sku: null, priceCents: 12000, stock: 10 },
        { optionValue: '240', sku: null, priceCents: 12001, stock: 10 },
      ]),
    );
    await db.prepare("INSERT INTO texts (key, value) VALUES ('shipping.freeOver', '120')").run();
    // No RESEND_API_KEY: nothing is sent.
    Object.assign(h.env, { DB: db, ENABLE_BANK_TRANSFER: 'false', EMAIL_FROM: 'a@example.test', SHOP_NOTIFY_EMAIL: '', RESEND_API_KEY: '', ORDER_LIMIT: { limit: async () => ({ success: true }) } });
    waiting = [];
  });
  afterEach(async () => {
    await Promise.allSettled(waiting);
    return dispose();
  });
  const place = async (id: string, total: number) => {
    const r = await createOrder(
      { name: 'Иван', phone: '0888123456', email: '', city: 'София', deliveryMethod: 'office', office: 'Еконт', paymentMethod: 'cod', total, freeShipping: true, items: [{ id, qty: 1 }] },
      (p) => waiting.push(p),
    );
    if (!r.ok) throw new Error(JSON.stringify(r));
    return (await getOrderByPublicId(db, r.publicId))!;
  };

  it('of exactly 120 € pays shipping, whatever the browser says; one cent more ships free', async () => {
    const paid = await place(ids[0], 12000);
    const free = await place(ids[1], 12001);
    expect([paid.freeShipping, free.freeShipping]).toEqual([false, true]);
    expect(customerEmail(paid, null).text).toContain('(без доставката)');
    expect(customerEmail(free, null).text).toContain('(с безплатна доставка)');
    expect(ownerEmail(paid).text).not.toContain('Безплатна доставка');
    expect(ownerEmail(free).text).toContain('куриера плаща магазинът');
  });

  it('never ships free by default: the owner switched it off', async () => {
    await db.prepare("DELETE FROM texts WHERE key = 'shipping.freeOver'").run();
    expect((await place(ids[1], 12001)).freeShipping).toBe(false);
  });

  it('keeps what it was promised when the amount changes later', async () => {
    const before = await place(ids[1], 12001);
    await db.prepare("UPDATE texts SET value = '200' WHERE key = 'shipping.freeOver'").run();
    expect((await place(ids[1], 12001)).freeShipping).toBe(false);
    expect((await getOrderByPublicId(db, before.publicId))!.freeShipping).toBe(true);
  });
});
