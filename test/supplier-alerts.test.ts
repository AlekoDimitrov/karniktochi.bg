import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addProduct } from './catalog-fixtures';
import { freshDb } from './d1';
import type { Email } from '../src/lib/email';
import { checkSupplier, FAILURE_LIMIT, GAMA_ELIT, NOJOVETE } from '../src/lib/supplier';
import { sendSupplierAlerts, supplierProblems } from '../src/lib/supplier-alerts';

const page = (price: string) => `<div class="price-wrapper">${price}</div><li class="product-stock">Наличност: В наличност</li>`;
const answers = (body: string, status = 200) => (async () => new Response(body, { status })) as unknown as typeof fetch;

describe('alerts about failed supplier checks', () => {
  let db: D1Database;
  let dispose: () => Promise<void>;
  let sent: Email[];
  const env = () => ({ DB: db, RESEND_API_KEY: 'k', EMAIL_FROM: 'shop@example.com', SHOP_NOTIFY_EMAIL: 'owner@example.com' }) as Env;
  const alert = (gaveUp = false, supplier = GAMA_ELIT) => sendSupplierAlerts(env(), supplier, gaveUp, async (_key, email) => void sent.push(email));
  const link = async (name: string, url: string) => {
    const id = await addProduct(db, { name });
    await db.prepare("INSERT INTO supplier_links (product_id, url, state, price_cents, checked_at) VALUES (?, ?, 'in', 10000, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))").bind(id, url).run();
    return id;
  };
  beforeEach(async () => {
    ({ db, dispose } = await freshDb());
    sent = [];
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await link('Нож А', 'https://gamaelit.bg/a');
    await link('Нож Б', 'https://nojovete.bg/bg/product/b');
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await dispose();
  });

  it('sends nothing while the checks work', async () => {
    await checkSupplier(db, answers(page('<div class="product-price">€100.00</div>')));
    await alert();
    expect(sent).toEqual([]);
    expect(await supplierProblems(db)).toEqual([]);
  });

  it('tells once that a site can’t be read, and again when it breaks later', async () => {
    await alert(true);
    await alert(true);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: 'owner@example.com', from: 'shop@example.com' });
    expect(sent[0].text).toContain('Gama Elit stopped');
    // The other shop's check doesn't count as this one working again.
    await alert(false, NOJOVETE);
    expect(await db.prepare("SELECT open FROM supplier_alerts WHERE key = 'down:gamaelit.bg'").first('open')).toBe(1);
    await alert();
    await db.prepare("UPDATE supplier_alerts SET sent_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-2 days')").run();
    await alert(true);
    expect(sent).toHaveLength(2);
  });

  it('reminds after a week', async () => {
    await alert(true);
    await db.prepare("UPDATE supplier_alerts SET sent_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-8 days')").run();
    await alert(true);
    expect(sent).toHaveLength(2);
  });

  it('notices a page that can’t be read, and one more later', async () => {
    for (let i = 0; i < FAILURE_LIMIT; i++) await checkSupplier(db, answers('busy', 503));
    await alert();
    expect(sent[0].text).toContain('Нож А');
    await db.prepare(`UPDATE supplier_links SET failures = ${FAILURE_LIMIT}`).run();
    await alert();
    expect(sent).toHaveLength(2);
    expect(sent[1].text).toContain('Нож Б');
  });

  it('notices a page without a price, but not at nojovete.bg, which shows none', async () => {
    for (let i = 0; i < FAILURE_LIMIT; i++) {
      await checkSupplier(db, answers(page('')));
      await checkSupplier(db, answers('<title>Нож</title><script>const PAGEINIT = {id: 13, target_id: 5};</script>'), NOJOVETE);
    }
    await alert();
    expect(sent[0].text).toContain('1 of 1 pages show no price');
    expect(sent[0].text).not.toContain('nojovete');
    await checkSupplier(db, answers(page('<div class="product-price">€100.00</div>')));
    expect(await supplierProblems(db)).toEqual([]);
  });

  it('notices a check that doesn’t run, from the other shop’s check', async () => {
    await db.prepare("UPDATE supplier_links SET checked_at = '2020-01-01T00:00:00Z' WHERE url LIKE '%nojovete%'").run();
    await alert();
    expect(sent[0].text).toContain('nojovete.bg has not been checked for more than 24 hours');
  });

  it('notices a shop that was never checked, once its products are a day old', async () => {
    await db.prepare("UPDATE supplier_links SET checked_at = NULL WHERE url LIKE '%nojovete%'").run();
    expect(await supplierProblems(db)).toEqual([]);
    await db.prepare("UPDATE products SET created_at = '2020-01-01T00:00:00Z'").run();
    expect((await supplierProblems(db)).map((p) => p.keys)).toEqual([['overdue:nojovete.bg']]);
  });

  it('tries again when the email didn’t go out', async () => {
    await sendSupplierAlerts(env(), GAMA_ELIT, true, async () => { throw new Error('refused'); });
    await alert(true);
    expect(sent).toHaveLength(1);
  });
});
