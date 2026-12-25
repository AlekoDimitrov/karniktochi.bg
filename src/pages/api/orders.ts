import type { APIRoute } from 'astro';
import { createOrder } from '../../lib/checkout';
import { BodyTooLargeError, readJson } from '../../lib/read-json';

export const prerender = false;

/** Far more than the largest valid order. */
const MAX_BODY_BYTES = 32 * 1024;

export const POST: APIRoute = async ({ request, locals }) => {
  let body: unknown;
  try {
    body = await readJson(request, MAX_BODY_BYTES);
  } catch (e) {
    return Response.json({ ok: false, errors: { items: 'items' } }, { status: e instanceof BodyTooLargeError ? 413 : 400 });
  }
  const result = await createOrder(body, (p) => locals.cfContext.waitUntil(p), request.headers.get('CF-Connecting-IP'));
  const status = result.ok ? 201 : 'tooManyRequests' in result ? 429 : 422;
  return Response.json(result, { status });
};
