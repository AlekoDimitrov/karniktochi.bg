import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { freshDb } from './d1';
import { addProduct } from './catalog-fixtures';
import { canonicalUrl, organizationJsonLd, sitemapProducts, sitemapXml } from '../src/lib/seo';

const site = new URL('https://karniktochi.com');

describe('sitemapProducts', () => {
  let db: D1Database;
  let dispose: () => Promise<void>;
  beforeEach(async () => ({ db, dispose } = await freshDb()));
  afterEach(() => dispose());

  it('lists only what customers can see: no drafts, archived or (after launch) demo products', async () => {
    const id = await addProduct(db, { name: 'Гюто' });
    await addProduct(db, { name: 'Чернова', status: 'draft' });
    await addProduct(db, { name: 'Стар', status: 'archived' });
    const noSizes = await addProduct(db, { name: 'Без размери' });
    await db.prepare(`UPDATE variants SET status = 'archived' WHERE product_id = ?`).bind(noSizes).run();
    await db.prepare(`UPDATE products SET updated_at = '2026-12-01T10:00:00.123Z' WHERE id = ?`).bind(id).run();
    expect(await sitemapProducts(db, { includeDemo: false })).toEqual([{ path: `/produkti/${id}/`, lastmod: '2026-12-01' }]);
    expect((await sitemapProducts(db, { includeDemo: true })).length).toBe(7);
  });
});

describe('sitemapXml', () => {
  it('writes full addresses and escapes them', () => {
    const out = sitemapXml(site, [{ path: '/' }, { path: '/produkti/a/?x=1&y=2', lastmod: '2026-12-01' }]);
    expect(out).toContain('<url><loc>https://karniktochi.com/</loc></url>');
    expect(out).toContain('<loc>https://karniktochi.com/produkti/a/?x=1&amp;y=2</loc><lastmod>2026-12-01</lastmod>');
  });
});

describe('canonicalUrl', () => {
  const of = (path: string) => canonicalUrl(site, new URL(path, 'https://karniktochi.kalekcho.workers.dev'), []);
  it('keeps the path and the page number, and drops the size and tracking parameters', () => {
    expect(of('/')).toBe('https://karniktochi.com/');
    expect(of('/produkti/gyuto/?v=210-mm&fbclid=abc')).toBe('https://karniktochi.com/produkti/gyuto/');
    expect(of('/produkti/?page=2&utm_source=x')).toBe('https://karniktochi.com/produkti/?page=2');
    expect(of('/produkti/?page=1')).toBe('https://karniktochi.com/produkti/');
  });
  it('is absent on pages nobody should find through a search', () => {
    for (const p of ['/kolichka/', '/porachka/', '/porachka/blagodarim/?id=0', '/nyama/']) expect(of(p)).toBeNull();
  });
});

it('describes the shop with full addresses', () => {
  const org = organizationJsonLd(site, {
    name: 'Карник Точи', email: 'team@karniktochi.com', phone: '+359 89 404 2223', street: 'ул. 1', city: 'София', postalCode: '1000', profiles: ['https://x.example'],
  });
  expect(org).toMatchObject({ '@type': 'Organization', url: 'https://karniktochi.com/', logo: 'https://karniktochi.com/favicon-192.png' });
});
