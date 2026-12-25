import { afterEach, beforeEach, expect, it } from 'vitest';
import { addProduct, variantIds } from './catalog-fixtures';
import { freshDb } from './d1';
import { brandLine, orderableVariants } from '../src/lib/catalog';

let db: D1Database;
let dispose: () => Promise<void>;
beforeEach(async () => ({ db, dispose } = await freshDb()));
afterEach(() => dispose());

it('the brand is shown beside a name only if the name doesn’t start with it', () => {
  expect(brandLine('Global', 'Global G-2 нож на готвача 20 см')).toBe('');
  expect(brandLine('Global', 'G-2 нож на готвача 20 см')).toBe('Global');
  expect(brandLine('Global', 'Globalist нож')).toBe('Global');
});

it('orders name the brand once', async () => {
  const [a] = await variantIds(db, await addProduct(db, { name: 'Global G-2 нож на готвача', brand: 'Global' }));
  const [b] = await variantIds(db, await addProduct(db, { name: 'Гюто', brand: 'Шибата' }));
  const v = await orderableVariants(db, [a, b], { showDemo: true } as never);
  expect([v.get(a)!.name, v.get(b)!.name]).toEqual(['Global G-2 нож на готвача', 'Шибата Гюто']);
});
