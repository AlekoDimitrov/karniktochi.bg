import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addProduct, order, variantIds } from './catalog-fixtures';
import { freshDb, setStock } from './d1';
import { deleteDraftProduct } from '../src/lib/admin-products';
import { changeStatus, insertOrder } from '../src/lib/orders';
import { answerPrice, checkSupplier, FAILURE_LIMIT, GAMA_ELIT, GIVE_UP_AFTER, NOJOVETE, readNojoveteList, readSupplierPage, supplierOf, supplierOverview } from '../src/lib/supplier';
import { supplierProblems } from '../src/lib/supplier-alerts';

const page = (availability: string, price = '<div class="product-price-new">€90.00</div> <div class="product-price-old">€1,100.50</div>') =>
  `<style>.product-stock{}</style><div class="product-price-group"><div class="price-wrapper">${price}</div></div><ul class="list-unstyled"> <li class="product-stock x-stock"><b>Наличност:</b> <span>${availability}</span></li></ul>`;
const NOW = "strftime('%Y-%m-%dT%H:%M:%SZ', 'now')";
const answers = (body: string, status = 200) => (async () => new Response(body, { status })) as unknown as typeof fetch;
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

const item = (id: number, title: string, price: number, sizes = 1) => ({ id, title, variations: Array.from({ length: sizes }, () => ({ price, selling_price: price / 2, currency: '€' })) });
/** nojovete.bg's list, two products a page. */
const listed = (items: ReturnType<typeof item>[], total = items.length) =>
  (async (url: string) => {
    const page = Number(new URL(url).searchParams.get('page'));
    return Response.json({ pagination: { total_results: total, total_pages: Math.ceil(items.length / 2) }, result: items.slice(page * 2 - 2, page * 2) });
  }) as unknown as typeof fetch;
describe('nojovete.bg', () => {
  it('reads all pages of the list: sold out from the name, the price before discount', async () => {
    const list = await readNojoveteList(listed([item(1, 'TOJIRO CLASSIC, F-808', 61.7), item(2, '*ИЗЧЕРПАН / TOJIRO', 219), item(3, 'MISONO', 5, 2)]), 0);
    expect(Object.fromEntries(list)).toEqual({
      1: { state: 'in', days: null, priceCents: 6170 }, 2: { state: 'out', days: null, priceCents: 21900 }, 3: { state: 'in', days: null, priceCents: null },
    });
  });
  it('refuses half a list, an empty one, a refusal and anything else', async () => {
    for (const get of [listed([item(1, 'A', 5)], 2), listed([]), answers('{}'), answers('<title>Just a moment...</title>'), answers('', 403)]) await expect(readNojoveteList(get, 0)).rejects.toThrow();
  });
  it('is told apart by the address', () => {
    expect(supplierOf('https://nojovete.bg/bg/product/1-a.html')).toBe(NOJOVETE);
    expect(supplierOf('https://www.gamaelit.bg/a')).toBe(GAMA_ELIT);
    expect(supplierOf('https://nojovete.bg.example.com/')).toBeUndefined();
  });
  it('has its own cron', () => {
    const cron = /NOJOVETE_CRON = '([^']+)'/.exec(readFileSync('src/worker.ts', 'utf8'))![1];
    expect(readFileSync('wrangler.jsonc', 'utf8')).toContain(`"${cron}"`);
  });
});

describe('the check', () => {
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
  /** At the next check, the supplier's page answers this. */
  const day = async (body: string | Error, status = 200) => {
    await db.prepare("UPDATE supplier_links SET checked_at = '2020-01-01T00:00:00Z'").run();
    return (await checkSupplier(db, (async () => {
      if (body instanceof Error) throw body;
      return new Response(body, { status });
    }) as unknown as typeof fetch)).changed;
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

  it('stays sold out while the supplier has none, also when a cancelled order gives its piece back', async () => {
    await day(page('Изчерпан'));
    await setStock(db, variant, 1);
    await day(page('Изчерпан'));
    expect((await now()).stock).toBe(0);
    await day(page('В наличност'));
    expect((await now()).stock).toBe(1);
  });

  it('puts a sold product whose page was gone back on sale when the page returns', async () => {
    const o = order([[variant, 1]]);
    o.items[0].productId = id;
    await insertOrder(db, o, {});
    for (let i = 0; i < 2; i++) await checkSupplier(db, answers('', 404));
    expect((await messages())[0]).toContain('removed');
    expect((await now()).stock).toBe(0);
    await day(page('В наличност'));
    expect((await now()).stock).toBe(1);
  });

  it('leaves a 0 that the owner typed alone', async () => {
    await setStock(db, variant, 0);
    await day(page('В наличност'));
    await day(page('Изчерпан'));
    await day(page('В наличност'));
    expect((await now()).stock).toBe(0);
  });

  describe('after a sale', () => {
    const sell = async () => {
      await db.prepare(`UPDATE supplier_links SET checked_at = ${NOW}`).run();
      const o = order([[variant, 1]]);
      o.items[0].productId = id;
      await insertOrder(db, o, {});
      expect((await now()).stock).toBe(0);
    };
    it('puts it back on sale only if the supplier still has it', async () => {
      await sell();
      expect((await checkSupplier(db, answers(page('В наличност')))).changed).toEqual([{ id, category: 'gotvarski' }]);
      expect((await now()).stock).toBe(1);
      // Only once per sale: a 0 typed afterwards stays.
      await setStock(db, variant, 0);
      await day(page('В наличност'));
      expect((await now()).stock).toBe(0);
    });
    it('stays sold out if the supplier has none, until it is back', async () => {
      await sell();
      await checkSupplier(db, answers(page('Изчерпан')));
      expect((await now()).stock).toBe(0);
      await day(page('В наличност'));
      expect((await now()).stock).toBe(1);
    });
    it('stays sold out while the page can’t be read, and tries again', async () => {
      await sell();
      await checkSupplier(db, answers('busy', 503));
      expect((await now()).stock).toBe(0);
      await checkSupplier(db, answers(page('В наличност')));
      expect((await now()).stock).toBe(1);
    });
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
    expect((await supplierProblems(db))[0].text).toContain('1 of 1 pages can’t be read');
    expect(FAILURE_LIMIT).toBeLessThanOrEqual(4);
  });

  describe('prices', () => {
    const at = (euro: string) => page('В наличност', `<div class="product-price">€${euro}</div>`);
    const ours = () => db.prepare('SELECT price_cents FROM variants WHERE id = ?').bind(variant).first<number>('price_cents');
    beforeEach(() => db.prepare('UPDATE supplier_links SET price_cents = 10000').run());
    it('follow the supplier up and down', async () => {
      expect(await day(at('120.00'))).toHaveLength(1);
      expect(await ours()).toBe(12000);
      await day(at('95.50'));
      expect(await ours()).toBe(9550);
      expect(await messages()).toHaveLength(2);
    });
    it('wait for the owner when the jump is big', async () => {
      for (const [price, cents] of [['10.00', 1000], ['140.00', 14000]] as const) {
        await day(at(price));
        expect(await ours()).toBe(10000);
        expect((await supplierOverview(db)).waiting).toMatchObject([{ id, ours: 10000, theirs: cents }]);
      }
      expect(await answerPrice(db, id, 1000, true)).toBeNull();
      expect(await answerPrice(db, id, 14000, true)).toEqual({ id, category: 'gotvarski' });
      expect(await ours()).toBe(14000);
      expect((await supplierOverview(db)).waiting).toEqual([]);
      await day(at('150.00'));
      expect(await ours()).toBe(15000);
    });
    it('go on following when a big jump turns out to be a mistake', async () => {
      await day(at('10.00'));
      await day(at('105.00'));
      expect(await ours()).toBe(10500);
      expect((await supplierOverview(db)).waiting).toEqual([]);
    });
    it('stay as the owner set them', async () => {
      await db.prepare('UPDATE variants SET price_cents = 11100 WHERE id = ?').bind(variant).run();
      await day(at('120.00'));
      expect(await ours()).toBe(11100);
      await db.prepare('UPDATE variants SET price_cents = 12000 WHERE id = ?').bind(variant).run();
      await day(at('10.00'));
      await answerPrice(db, id, 1000, false);
      await day(at('11.00'));
      expect(await ours()).toBe(12000);
    });
  });

  it('reads every page each time, but stops when their site doesn’t answer', async () => {
    for (let i = 0; i < 20; i++) {
      const other = await addProduct(db, { name: `Нож ${i}` });
      await db.prepare("INSERT INTO supplier_links (product_id, url, state) VALUES (?, 'https://supplier.test/b', 'in')").bind(other).run();
    }
    const good = vi.fn(answers(page('В наличност')));
    await checkSupplier(db, good);
    expect(good).toHaveBeenCalledTimes(21);
    const down = vi.fn(answers('busy', 503));
    await checkSupplier(db, down);
    expect(down.mock.calls.length).toBeGreaterThanOrEqual(GIVE_UP_AFTER);
    expect(down.mock.calls.length).toBeLessThan(21);
  });

  it('keeps a cancelled order’s piece off sale while the supplier has none', async () => {
    const o = order([[variant, 1]]);
    o.items[0].productId = id;
    await insertOrder(db, o, {});
    const orderId = (await db.prepare('SELECT MAX(id) AS id FROM orders').first<number>('id'))!;
    await day(page('Изчерпан'));
    await changeStatus(db, orderId, 'new', 'cancelled');
    expect((await now()).stock).toBe(0);
    await day(page('В наличност'));
    expect((await now()).stock).toBe(1);
  });

  it('reads each shop by itself, and sells out and back with nojovete.bg', async () => {
    await db.prepare("UPDATE supplier_links SET url = 'https://nojovete.bg/bg/product/1-a.html'").run();
    const get = vi.fn(listed([item(1, 'ИЗЧЕРПАН * TOJIRO', 1100.5)]));
    await checkSupplier(db, get);
    expect(get).not.toHaveBeenCalled();
    await checkSupplier(db, get, NOJOVETE);
    expect((await now()).stock).toBe(0);
    await checkSupplier(db, listed([item(1, 'TOJIRO', 1000)]), NOJOVETE);
    expect((await now()).stock).toBe(1);
    expect(await db.prepare('SELECT price_cents FROM supplier_links').first('price_cents')).toBe(100000);
    // A list that can't be read changes nothing and counts no product as removed.
    for (let i = 0; i < 3; i++) expect(await checkSupplier(db, answers('', 403), NOJOVETE)).toEqual({ changed: [], gaveUp: true });
    expect((await now()).stock).toBe(1);
    for (let i = 0; i < 2; i++) await checkSupplier(db, listed([item(2, 'Друг', 5)]), NOJOVETE);
    expect((await now()).stock).toBe(0);
  });

  it('does not stand in the way of deleting a draft', async () => {
    const draft = await addProduct(db, { name: 'Чернова', status: 'draft' });
    await db.prepare("INSERT INTO supplier_links (product_id, url) VALUES (?, 'https://supplier.test/c')").bind(draft).run();
    expect((await deleteDraftProduct(db, bucket, draft)).ok).toBe(true);
  });
});
