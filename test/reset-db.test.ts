import { spawnSync } from 'node:child_process';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { freshDb, migrate } from './d1';
import { REFERENCES_SQL, TABLES_SQL, dropStatements } from '../scripts/reset-db.mjs';
import { insertOrder } from '../src/lib/orders';

let db: D1Database;
let dispose: () => Promise<void>;
beforeEach(async () => ({ db, dispose } = await freshDb()));
afterEach(() => dispose());
const all = async <T>(sql: string) => (await db.prepare(sql).all<T>()).results;

it('drops every table of a database with orders, after which all migrations apply again', async () => {
  const item = { variantId: 'demo-1', productId: 'demo-1', name: 'Нож', optionLabel: '', unitPriceCents: 100, quantity: 1 };
  await insertOrder(db, { customerName: 'А', phone: '+359888123456', email: null, city: 'София', deliveryMethod: 'office', deliveryDetails: 'Е', customerNote: '', paymentMethod: 'cod', items: [item] }, {});
  const tables = (await all<{ name: string }>(TABLES_SQL)).map((t) => t.name);
  expect(tables).toEqual(expect.arrayContaining(['orders', 'order_items', 'products', 'variants', 'stock', 'product_photos']));
  await db.batch(dropStatements(tables, await all(REFERENCES_SQL)).map((s: string) => db.prepare(s)));
  expect(await all(TABLES_SQL)).toEqual([]);
  await migrate(db);
  expect(await all('SELECT id FROM orders')).toEqual([]);
  expect(await all('SELECT id FROM products')).toHaveLength(6);
  // Order numbers start again from KT-00001.
  const placed = await insertOrder(db, { customerName: 'А', phone: '+359888123456', email: null, city: 'София', deliveryMethod: 'office', deliveryDetails: 'Е', customerNote: '', paymentMethod: 'cod', items: [item] }, {});
  expect(placed.reference).toBe('KT-00001');
});

it('refuses production without a person at a terminal, and any other target', () => {
  // A PATH without npx: even if the check were broken, nothing could reach Cloudflare from this test.
  const run = (...args: string[]) => spawnSync(process.execPath, ['scripts/reset-db.mjs', ...args], { env: { PATH: '/nonexistent' } as unknown as NodeJS.ProcessEnv, encoding: 'utf8', input: 'delete all production data\n' });
  expect(run('production')).toMatchObject({ status: 2, stderr: expect.stringContaining('needs a person at a terminal') });
  expect(run()).toMatchObject({ status: 2 });
  expect(run('karniktochi')).toMatchObject({ status: 2 });
  expect(run('toString')).toMatchObject({ status: 2 });
});
