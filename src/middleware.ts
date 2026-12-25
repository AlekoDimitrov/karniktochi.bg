import { defineMiddleware } from 'astro:middleware';
import { env } from 'cloudflare:workers';
import { verifyAccess } from './lib/access';
import { isSameOriginRequest } from './lib/admin-origin';
import { cacheControlFor } from './lib/cache-policy';
import { NOINDEX, robotsHeaders } from './lib/robots';
import { SECURITY_HEADERS } from './lib/security-headers';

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

export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname } = context.url;
  if (pathname !== '/admin' && !pathname.startsWith('/admin/')) {
    // Every storefront response says whether Workers Cache may keep it (see cache-policy.ts).
    const res = await next();
    const cacheControl = cacheControlFor(context.request.method, pathname, {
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
  return setHeaders(await next(), adminHeaders);
});
