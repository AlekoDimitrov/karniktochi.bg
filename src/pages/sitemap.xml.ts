import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { categoryIds } from '../i18n/bg';
import { cacheTagHeader, tags } from '../lib/cache-policy';
import { visibility } from '../lib/products';
import { legalIndex } from '../lib/texts';
import { sitemapLegal, sitemapProducts, sitemapXml } from '../lib/seo';

export const prerender = false;

/** GET /sitemap.xml. Cached like the listing and purged with it when a product changes. */
export const GET: APIRoute = async ({ site, locals }) => {
  const pages = ['/', '/produkti/', ...categoryIds.map((c) => `/kategoriya/${c}/`)].map((path) => ({ path }));
  return new Response(sitemapXml(site!, [...pages, ...sitemapLegal(legalIndex(locals.texts)), ...(await sitemapProducts(env.DB, visibility))]), {
    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Tag': cacheTagHeader([tags.listing]) },
  });
};
