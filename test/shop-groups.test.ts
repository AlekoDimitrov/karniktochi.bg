import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { addProduct, order, variantIds } from './catalog-fixtures';
import { freshDb } from './d1';
import { CATEGORIES, listPublicPage, menuData, searchPublicPage } from '../src/lib/catalog';
import { BEST_SELLERS_MIN, collectionBySlug, COLLECTIONS, KNOWN_TYPES } from '../src/lib/collections';
import { visibleLinks } from '../src/lib/menu';
import { insertOrder } from '../src/lib/orders';
import { searchIds, type SearchRow } from '../src/lib/search';

const live = { includeDemo: false };
const row = (id: string, name: string, over: Partial<SearchRow> = {}): SearchRow => ({ id, name, brand: '', type: '', series: '', category: 'gotvarski', skus: null, ...over });
const rows = [
  row('fil', 'Yaxell Zen нож за филетиране 18 см', { brand: 'Yaxell', type: 'Нож за филетиране', series: 'Yaxell Zen', skus: 'YL-35507' }),
  row('ran', 'Yaxell Ran 69 Santoku 16,5 см', { brand: 'Yaxell', type: 'Сантоку', series: 'Yaxell Ran 69', skus: 'YL-36001' }),
  row('g2', 'Global G-2 нож на готвача 20 см', { brand: 'Global', type: 'Готварски нож', series: 'Global G', skus: 'G-2' }),
  row('g20', 'Global G-20 нож за филетиране 21 см', { brand: 'Global', type: 'Нож за филетиране', skus: 'G-20' }),
  row('set', 'Yaxell Ran 69 комплект от 2 ножа', { brand: 'Yaxell', type: 'Комплект ножове' }),
  row('stone', 'Точилен камък 1000', { brand: 'Suehiro', category: 'kamani' }),
];

describe('search', () => {
  const find = (q: string) => searchIds(rows, q);
  it('finds names in Cyrillic or Latin, in any case and spelling', () => {
    for (const q of ['Santoku', 'сантоку', 'САНТОКУ ', 'яксел сантоку', 'santoku 16.5', 'сантоку 16,5 yaxell']) expect(find(q), q).toEqual(['ran']);
    expect(searchIds([{ id: 't', name: 'Tojiro Classic F-808', brand: 'Tojiro', type: 'Готварски нож', series: '', category: 'gotvarski', skus: 'F-808' }], 'тоджиро ф-808')).toEqual(['t']);
    expect(searchIds([{ id: 't', name: 'Tojiro Classic F-808', brand: 'Tojiro', type: 'Готварски нож', series: '', category: 'gotvarski', skus: 'F-808' }], 'фуджитора')).toEqual(['t']);
    for (const q of ['глобал', 'GLOBAL']) expect(find(q), q).toEqual(['g2', 'g20']);
    expect(find('комплекти')).toEqual(['set']);
  });
  it('finds model numbers with or without the dash, the exact one first', () => {
    for (const q of ['G-2', 'g2', 'Г-2']) expect(find(q), q).toEqual(['g2', 'g20']);
    for (const q of ['YL-36001', 'yl36001', '36001']) expect(find(q), q).toEqual(['ran']);
  });
  it('takes a short word only at the start of a word, and needs every word', () => {
    expect(find('ran')).toEqual(['ran', 'set']);
    expect(find('global сантоку')).toEqual([]);
    expect(find('ножове за филетиране')).toEqual(['fil', 'g20']);
    expect(find('ножове')).not.toContain('stone');
  });
  it('finds paring and petty knives by their Bulgarian names too', () => {
    const small = [row('gs8', 'Global GS-8 Paring 7 см', { type: 'Paring' }), row('gs3', 'Global GS-3 Petty 13 см', { type: 'Petty / Utility' })];
    for (const q of ['нож за белене', 'ножове за белене', 'paring']) expect(searchIds(small, q), q).toEqual(['gs8']);
    for (const q of ['универсален нож', 'petty', 'utility', 'пети', 'петти', 'ютилити']) expect(searchIds(small, q), q).toEqual(['gs3']);
  });
  it('finds nothing for nothing, and survives odd input', () => {
    for (const q of ['', '   ', '%', "'; DROP TABLE products;--", '<b>', '日本']) expect(Array.isArray(find(q)), q).toBe(true);
    expect(find('')).toEqual([]);
    expect(find('%')).toEqual([]);
  });
});

it('gives every group its own address, apart from the categories', () => {
  const slugs = COLLECTIONS.map((c) => c.slug);
  expect(new Set([...slugs, ...CATEGORIES]).size).toBe(slugs.length + CATEGORIES.length);
  for (const s of slugs) expect(s).toMatch(/^[a-z0-9-]+$/);
  expect(KNOWN_TYPES).toContain('Сантоку');
});

describe('groups in the database', () => {
  let db: D1Database;
  let dispose: () => Promise<void>;
  let ids: Record<string, string>;
  beforeEach(async () => {
    ({ db, dispose } = await freshDb());
    ids = {};
    let minute = 0;
    const add = async (key: string, over: Parameters<typeof addProduct>[1]) => {
      ids[key] = await addProduct(db, over);
      await db.prepare('UPDATE products SET created_at = ? WHERE id = ?').bind(`2026-10-01T00:0${minute++}:00Z`, ids[key]).run();
    };
    await add('deba', { name: 'Деба', type: 'Деба', brand: 'Global' });
    await add('santoku', { name: 'Сантоку', type: 'Сантоку', brand: 'Yaxell', category: 'malki' });
    await add('bread', { name: 'За хляб', type: 'Нож за хляб', brand: 'GLOBAL' });
    await add('stone', { name: 'Камък', category: 'kamani', brand: 'Suehiro' });
    await add('draft', { name: 'Чернова', type: 'Накири', brand: 'Скрита', status: 'draft' });
  });
  afterEach(() => dispose());
  const list = async (slug: string) => (await listPublicPage(db, live, { page: 1, ...collectionBySlug(slug)! })).products.map((p) => p.id);
  const sell = async (key: string, quantity: number, status = 'new') => {
    const [variant] = await variantIds(db, ids[key]);
    await db.prepare('UPDATE stock SET quantity = 50 WHERE variant_id = ?').bind(variant).run();
    const o = order([[variant, quantity]]);
    o.items[0].productId = ids[key];
    await insertOrder(db, o, {});
    await db.prepare('UPDATE orders SET status = ? WHERE id = (SELECT MAX(id) FROM orders)').bind(status).run();
  };

  it('list knives by type, by use and all together, newest first', async () => {
    expect(await list('santoku')).toEqual([ids.santoku]);
    expect(await list('za-riba')).toEqual([ids.deba]);
    expect(await list('kuhnenski-nozhove')).toEqual([ids.bread, ids.santoku, ids.deba]);
  });

  it('list one brand however it was typed', async () => {
    const { brands } = await menuData(db, live);
    expect(brands.map((b) => b.slug).sort()).toEqual(['global', 'suehiro', 'yaxell']);
    const { products } = await listPublicPage(db, live, { page: 1, brands: brands.find((b) => b.slug === 'global')!.spellings });
    expect(products.map((p) => p.id)).toEqual([ids.bread, ids.deba]);
  });

  it('stop the newest group at its number, also across pages', async () => {
    const page = (n: number) => listPublicPage(db, live, { page: n, perPage: 2, newest: 3 });
    expect((await page(1)).products.map((p) => p.id)).toEqual([ids.stone, ids.bread]);
    expect(await page(2)).toMatchObject({ total: 3, pages: 2, products: [{ id: ids.santoku }] });
  });

  it('rank best-sellers by what was really ordered, without cancelled and refused orders', async () => {
    expect(await list('nay-prodavani')).toEqual([]);
    await sell('deba', 1);
    await sell('santoku', 3);
    await sell('bread', 9, 'cancelled');
    await sell('stone', 9, 'refused');
    expect(await list('nay-prodavani')).toEqual([ids.santoku, ids.deba]);
    expect((await menuData(db, live)).sold).toBe(2);
  });

  it('show only groups with products in the menu, and best-sellers only once there are enough', async () => {
    const shown = (sold: number, types: string[]) => visibleLinks(COLLECTIONS, { sold, types: new Set(types) }).map((c) => c.slug);
    const menu = await menuData(db, live);
    expect(menu.types.has('Накири')).toBe(false);
    expect(shown(0, [...menu.types])).toEqual(expect.arrayContaining(['novi', 'santoku', 'za-hlyab']));
    expect(shown(0, [...menu.types])).not.toContain('nakiri');
    expect(shown(BEST_SELLERS_MIN - 1, [])).not.toContain('nay-prodavani');
    expect(shown(BEST_SELLERS_MIN, [])).toContain('nay-prodavani');
  });

  it('page through search results', async () => {
    expect(await searchPublicPage(db, live, 'нож', 1, 2)).toMatchObject({ total: 3, pages: 2 });
    expect((await searchPublicPage(db, live, 'нож', 2, 2)).products.map((p) => p.id)).toEqual([ids.deba]);
    expect(await searchPublicPage(db, live, 'чернова', 1)).toMatchObject({ total: 0, pages: 1, products: [] });
  });
});

it('skinning knives are under "За месо" and found by either name', () => {
  expect(collectionBySlug('za-meso')?.types).toContain('Нож за дране');
  const rows = [row('g28', 'Global G-28 нож за дране 18 см', { type: 'Нож за дране' }), row('g3', 'Global G-3 нож за месо 21 см', { type: 'Нож за месо' })];
  for (const q of ['skinning knife', 'нож за дране', 'ножове за дране']) expect(searchIds(rows, q), q).toEqual(['g28']);
});
