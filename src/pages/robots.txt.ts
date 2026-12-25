import type { APIRoute } from 'astro';
import { robotsTxt } from '../lib/robots';

// Built into a static file (dist/client/robots.txt), so the Worker never answers it. Its content depends on
// the LAUNCH build variable (src/lib/robots.ts).
export const prerender = true;

export const GET: APIRoute = ({ site }) =>
  new Response(robotsTxt(import.meta.env.LAUNCH, new URL('/sitemap.xml', site).href), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
