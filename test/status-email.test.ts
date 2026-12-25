import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { freshDb } from './d1';
import { ORDER_STATUSES, changeStatus, insertOrder, type OrderStatus, setInternalNote } from '../src/lib/orders';

// Changing an order in the admin never emails the customer (DECISIONS 2026-11-26): only placing an order does.

let db: D1Database;
let dispose: () => Promise<void>;
beforeEach(async () => ({ db, dispose } = await freshDb()));
afterEach(() => {
  vi.unstubAllGlobals();
  return dispose();
});

it('sends nothing on any status change or note', async () => {
  const newOrder = () =>
    insertOrder(
      db,
      {
        customerName: 'Иван', phone: '+359888123456', email: 'ivan@example.test', city: 'София', deliveryMethod: 'office',
        deliveryDetails: 'Еконт', customerNote: '', paymentMethod: 'cod',
        items: [{ variantId: 'v', productId: 'v', name: 'Нож', optionLabel: '', unitPriceCents: 100, quantity: 1 }],
      },
      { v: 50 },
    );
  // One order per starting status, so every pair of statuses is tried and the orders can run side by side.
  const orders = await Promise.all(ORDER_STATUSES.map(async (from) => ({ from, id: (await newOrder()).id })));
  // Emails go out through fetch (src/lib/email.ts).
  const fetchSpy = vi.fn(async () => new Response('{}'));
  vi.stubGlobal('fetch', fetchSpy);
  await Promise.all(
    orders.map(async ({ from, id }) => {
      let now: OrderStatus = 'new';
      for (const to of ORDER_STATUSES) {
        await changeStatus(db, id, now, from);
        await changeStatus(db, id, from, to);
        now = to;
      }
      await setInternalNote(db, id, 'Обадих се');
    }),
  );
  expect(fetchSpy).not.toHaveBeenCalled();
});

it('only the checkout can send email', () => {
  const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /\.(ts|astro)$/.test(f));
  const senders = files.filter((f) => /\b(sendEmail|orderEmails|customerEmail)\b|api\.resend\.com/.test(readFileSync(join('src', f), 'utf8')));
  expect(senders.sort()).toEqual(['lib/checkout.ts', 'lib/email.ts']);
  // …and in the checkout, only from createOrder().
  const calls = readFileSync('src/lib/checkout.ts', 'utf8').match(/sendOrderEmails\(/g);
  expect(calls).toHaveLength(2);
});
