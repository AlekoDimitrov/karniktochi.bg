// Search engine extras: the sitemap, canonical addresses and the shop's Organization data. The site's own
// address comes from `site` in astro.config.mjs (staging has its own). Pure functions, tested in test/seo.test.ts.
import { isCacheablePage } from './cache-policy';
import type { Visibility } from './catalog';
import type { LegalPage } from '../i18n/legal';

type LegalState = Pick<LegalPage, 'path' | 'draft'>;

/** Most products listed in the sitemap (the format's limit is 50,000 addresses). */
const SITEMAP_MAX = 45000;

const xml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!);

/** The products customers can see, newest first, with the day of their last change (YYYY-MM-DD). */
export async function sitemapProducts(db: D1Database, vis: Visibility): Promise<{ path: string; lastmod: string }[]> {
  const rows = await db
    .prepare(
      `SELECT p.id, substr(p.updated_at, 1, 10) AS day FROM products p
       WHERE p.status = 'published' AND (?1 = 1 OR p.is_demo = 0)
         AND EXISTS (SELECT 1 FROM variants v WHERE v.product_id = p.id AND v.status = 'active')
       ORDER BY p.created_at DESC, p.id LIMIT ${SITEMAP_MAX}`,
    )
    .bind(vis.includeDemo ? 1 : 0)
    .all<{ id: string; day: string }>();
  return rows.results.map((r) => ({ path: `/produkti/${r.id}/`, lastmod: r.day }));
}

/** The legal pages for the sitemap: drafts are left out until their review is done. */
export const sitemapLegal = (pages: LegalState[]) => pages.filter((p) => !p.draft).map(({ path }) => ({ path }));

/** sitemap.xml for these paths on `site`. */
export function sitemapXml(site: URL, pages: { path: string; lastmod?: string }[]): string {
  const urls = pages.map(({ path, lastmod }) => {
    const day = lastmod ? `<lastmod>${xml(lastmod)}</lastmod>` : '';
    return `<url><loc>${xml(new URL(path, site).href)}</loc>${day}</url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

/**
 * The one address search engines should list for a page: its path, plus the page number of a listing. The size
 * (?v=) and any tracking parameters are left out. Null for pages that aren't meant to be found (cart, checkout,
 * legal drafts).
 */
export function canonicalUrl(site: URL, url: URL, legal: LegalState[]): string | null {
  if (!isCacheablePage(url.pathname) && !legal.some((p) => !p.draft && p.path === url.pathname)) return null;
  const canonical = new URL(url.pathname, site);
  const page = url.searchParams.get('page');
  if (page && page !== '1') canonical.searchParams.set('page', page);
  return canonical.href;
}

export type ShopContact = { name: string; email: string; phone: string; street: string; city: string; postalCode: string; profiles: string[] };

/** schema.org Organization data for the home page. */
export const organizationJsonLd = (site: URL, shop: ShopContact) => ({
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: shop.name,
  url: new URL('/', site).href,
  logo: new URL('/favicon-192.png', site).href,
  email: shop.email,
  telephone: shop.phone,
  address: { '@type': 'PostalAddress', streetAddress: shop.street, addressLocality: shop.city, postalCode: shop.postalCode, addressCountry: 'BG' },
  sameAs: shop.profiles,
});
