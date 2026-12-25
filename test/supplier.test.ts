import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addProduct, variantIds } from './catalog-fixtures';
import { freshDb, setStock } from './d1';
import { deleteDraftProduct } from '../src/lib/admin-products';
import { checkSupplier, FAILURE_LIMIT, readSupplierPage, supplierOverview } from '../src/lib/supplier';

const page = (availability: string, price = '<div class="product-price-new">€90.00</div> <div class="product-price-old">€1,100.50</div>') =>
  `<style>.product-stock{}</style><div class="product-price-group"><div class="price-wrapper">${price}</div></div><ul class="list-unstyled"> <li class="product-stock x-stock"><b>Наличност:</b> <span>${availability}</span></li></ul>`;
const LATER = 'Доставка до 30 работни дни';

describe('reading a supplier page', () => {
  it('knows the availability and the price before discount', () => {
    expect(readSupplierPage(page('В наличност'))).toEqual({ state: 'in', days: null, priceCents: 110050 });
    expect(readSupplierPage(page(LATER, '<div class="product-price">€45.10</div>'))).toEqual({ state: 'delayed', days: 30, priceCents: 4510 });
    for (const none of ['Неналичен', 'Изчерпан', 'Няма в наличност', 'Не е в наличност']) expect(readSupplierPage(page(none))?.state, none).toBe('out');
  });
  it('does not guess', () => {
    for (const html of ['', '<h1>Moment, checking your browser</h1>', page('Очаквайте скоро')]) expect(readSupplierPage(html)).toBeNull();
  });
});

describe('the daily check', () => {
  let db: D1Database;
  let bucket: R2Bucket;
  let dispose: () => Promise<void>;
  let id: string;
  let variant: string;
  beforeEach(async () => {
    ({ db, bucket, dispose } = await freshDb());
    id = await addProduct(db, { name: 'Нож', summary: 'Нож с острие 20 см.' });
    [variant] = await variantIds(db, id);
    await setStock(db, variant, 1);
    await db.prepare("INSERT INTO supplier_links (product_id, url, state, price_cents) VALUES (?, 'https://supplier.test/a', 'in', 110050)").bind(id).run();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await dispose();
  });
  /** One day later, the supplier's page answers this. */
  const day = async (body: string | Error, status = 200) => {
    await db.prepare("UPDATE supplier_links SET checked_at = '2020-01-01T00:00:00Z'").run();
    return checkSupplier(db, (async () => {
      if (body instanceof Error) throw body;
      return new Response(body, { status });
    }) as unknown as typeof fetch);
  };
  const now = async () => ({
    stock: await db.prepare('SELECT quantity FROM stock WHERE variant_id = ?').bind(variant).first<number>('quantity'),
    summary: await db.prepare('SELECT summary FROM products WHERE id = ?').bind(id).first<string>('summary'),
  });
  const messages = async () => (await supplierOverview(db)).changes.map((c) => c.message);
  const start = { stock: 1, summary: 'Нож с острие 20 см.' };

  it('changes nothing while the supplier changes nothing', async () => {
    expect(await day(page('В наличност'))).toEqual([]);
    expect(await now()).toEqual(start);
    expect(await messages()).toEqual([]);
  });

  it('adds the delivery time and takes it away again', async () => {
    expect(await day(page(LATER))).toEqual([{ id, category: 'gotvarski' }]);
    expect(await now()).toEqual({ stock: 1, summary: 'Нож с острие 20 см. Доставка до 30 работни дни.' });
    await day(page('В наличност'));
    expect(await now()).toEqual(start);
    expect(await messages()).toHaveLength(2);
  });

  it('sells out with the supplier and puts the stock back afterwards', async () => {
    await day(page('Изчерпан'));
    expect((await now()).stock).toBe(0);
    await day(page('Изчерпан'));
    await day(page('В наличност'));
    expect(await now()).toEqual(start);
  });

  it('leaves a stock the owner typed in the meantime alone', async () => {
    await day(page('Изчерпан'));
    await setStock(db, variant, 5);
    await day(page('Изчерпан'));
    expect((await now()).stock).toBe(5);
    await day(page('В наличност'));
    expect((await now()).stock).toBe(5);
  });

  it('believes a missing page only the second day', async () => {
    await day('', 404);
    expect((await now()).stock).toBe(1);
    await day('', 404);
    expect((await now()).stock).toBe(0);
    expect((await messages())[0]).toContain('removed');
  });

  it('changes nothing when the site is down, blocks us or looks different, and says so after a while', async () => {
    for (const [body, status] of [[new Error('timeout'), 0], ['busy', 503], ['<h1>Нов сайт</h1>', 200], ['no', 403]] as const) await day(body, status || 200);
    expect(await now()).toEqual(start);
    expect(await messages()).toHaveLength(1);
    expect((await supplierOverview(db)).unread).toBe(1);
    expect(FAILURE_LIMIT).toBeLessThanOrEqual(4);
  });

  it('reports a new price without changing ours', async () => {
    await day(page('В наличност', '<div class="product-price">€120.00</div>'));
    expect((await messages())[0]).toContain('€1100.50 → €120.00');
    expect(await db.prepare('SELECT price_cents FROM variants WHERE id = ?').bind(variant).first('price_cents')).toBe(10000);
  });

  it('reads each page once a day, a few at a time', async () => {
    const get = vi.fn(async () => new Response(page('В наличност'))) as unknown as typeof fetch;
    await addProduct(db, { name: 'Втори' }).then((b) => db.prepare("INSERT INTO supplier_links (product_id, url) VALUES (?, 'https://supplier.test/b')").bind(b).run());
    for (let i = 0; i < 4; i++) await checkSupplier(db, get);
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('does not stand in the way of deleting a draft', async () => {
    const draft = await addProduct(db, { name: 'Чернова', status: 'draft' });
    await db.prepare("INSERT INTO supplier_links (product_id, url) VALUES (?, 'https://supplier.test/c')").bind(draft).run();
    expect((await deleteDraftProduct(db, bucket, draft)).ok).toBe(true);
  });
});
