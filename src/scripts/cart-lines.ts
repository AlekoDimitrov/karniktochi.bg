// Details for the cart's variants from GET /api/cart-lines. The cart and checkout pages don't embed the
// catalog; they ask for just the variants in the cart, CART_LINES_MAX ids per request.
import { CART_LINES_MAX, type CartLineInfo } from '../lib/catalog';

export type CartLines = Record<string, CartLineInfo>;

const RETRY_MS = 700;

// One request, repeated once after a moment if it failed on the way or on the server: on a phone the first
// request of a page is the one that gets lost. A request the server refused (4xx) isn't repeated.
async function getLines(url: string): Promise<CartLines> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url).catch(() => null);
    if (res?.ok) return (await res.json()) as CartLines;
    if (attempt === 2 || (res && res.status < 500)) throw new Error(`cart-lines ${res?.status ?? 'no connection'}`);
    await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
  }
}

/** Details per variant id; ids missing from the result can't be ordered. Null if a request failed twice. */
export async function fetchCartLines(ids: string[]): Promise<CartLines | null> {
  // An id that isn't a variant id at all (old or edited localStorage) is simply unavailable.
  const valid = [...new Set(ids)].filter((id) => /^[a-z0-9_-]{1,64}$/.test(id));
  const chunks: string[][] = [];
  for (let i = 0; i < valid.length; i += CART_LINES_MAX) chunks.push(valid.slice(i, i + CART_LINES_MAX));
  try {
    const parts = await Promise.all(
      chunks.map((chunk) => getLines(`/api/cart-lines?ids=${chunk.map(encodeURIComponent).join(',')}`)),
    );
    return Object.assign({}, ...parts);
  } catch {
    return null;
  }
}
