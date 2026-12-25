import type { APIContext } from 'astro';
import { defineMiddleware } from 'astro:middleware';
import { env } from 'cloudflare:workers';
import { verifyAccess } from './lib/access';
import { isSameOriginRequest } from './lib/admin-origin';
import { cacheControlFor, NO_STORE } from './lib/cache-policy';
import { NOINDEX, robotsHeaders } from './lib/robots';
import { SECURITY_HEADERS } from './lib/security-headers';
import { readTexts, siteTexts, type SavedTexts } from './lib/texts';

// No X-Robots-Tag once the site is built with LAUNCH=1 (src/lib/robots.ts).
const robots = robotsHeaders(import.meta.env.LAUNCH);

// Response.redirect() and some fetched responses have immutable headers; copy those before setting.
function setHeaders(res: Response, headers: Record<string, string>): Response {
  try {
    for (const [k, v] of Object.entries(headers)) res.headers.set(k, v);
    return res;
  } catch {
    const copy = new Response(res.body, res);
    for (const [k, v] of Object.entries(headers)) copy.headers.set(k, v);
    return copy;
  }
}

/** Puts the site's texts in Astro.locals. If D1 fails, the originals show; returns false so that page isn't cached. */
async function loadTexts(context: APIContext): Promise<boolean> {
  let texts: SavedTexts = new Map();
  let ok = true;
  // Prerendered files have no database, and the /api/ answers hold no texts.
  if (!context.isPrerendered && !context.url.pathname.startsWith('/api/')) {
    try {
      texts = await readTexts(env.DB);
    } catch (e) {
      console.error('Reading the site texts failed; showing the originals:', e);
      ok = false;
    }
  }
  context.locals.texts = texts;
  context.locals.bg = siteTexts(texts);
  return ok;
}

export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname } = context.url;
  if (pathname !== '/admin' && !pathname.startsWith('/admin/')) {
    // Every storefront response says whether Workers Cache may keep it (see cache-policy.ts).
    const complete = await loadTexts(context);
    const res = await next();
    const cacheControl = !complete ? NO_STORE : cacheControlFor(context.request.method, pathname, {
      status: res.status,
      setsCookie: res.headers.has('Set-Cookie'),
    });
    return setHeaders(res, { 'Cache-Control': cacheControl, ...SECURITY_HEADERS, ...robots });
  }

  // Admin responses are never cached anywhere. The cache key doesn't include the host, so this matters
  // even though Cloudflare Access only protects /admin.
  const adminHeaders = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': NOINDEX, ...SECURITY_HEADERS };
  // Local dev has no Cloudflare Access in front of it.
  if (!import.meta.env.DEV) {
    const user = await verifyAccess(context.request, env.ACCESS_TEAM_DOMAIN, env.ACCESS_AUD);
    if (!user) return new Response('Forbidden', { status: 403, headers: adminHeaders });
  }
  // Every admin change must come from an admin page on this site (see admin-origin.ts). Checked in dev too.
  if (!isSameOriginRequest(context.request, context.url.origin)) {
    return new Response('Forbidden: cross-site request', { status: 403, headers: adminHeaders });
  }
  // The product preview shows storefront texts.
  await loadTexts(context);
  return setHeaders(await next(), adminHeaders);
});
