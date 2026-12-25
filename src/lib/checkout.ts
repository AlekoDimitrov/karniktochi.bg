import { env } from 'cloudflare:workers';
import { parseCheckout, type CheckoutField, type CheckoutInput, type FieldError } from './checkout-input';
import { bankTransfer } from './config';
import { clientKey } from './client-key';
import { deliver, orderEmails } from './email';
import { orderableVariants } from './catalog';
import { getOrder, getOrderByPublicId, insertOrder, itemTitle, OutOfStockError, recentOrdersByEmail, type Order } from './orders';
import { visibility } from './products';
import { isFreeShipping } from './shipping';
import { readTexts, siteTexts, type SiteTexts } from './texts';

export type CreateOrderResult =
  /** `changed`: an earlier attempt of this checkout was already saved, with other items or details than this one. */
  | { ok: true; publicId: string; reference: string; changed?: 'items' | 'details' }
  | { ok: false; errors: Partial<Record<CheckoutField, FieldError>> }
  | { ok: false; outOfStock: string[] }
  | { ok: false; priceChanged: true }
  | { ok: false; tooManyRequests: true };

/** Emails to one customer address in 24 hours; further orders are saved without one. */
const CUSTOMER_EMAILS_PER_DAY = 3;

/**
 * The one entry point for placing an order: validate, price from D1, save and reserve
 * stock, then send the emails in the background.
 * `ip` is the visitor's address, for the limit on orders per minute (ORDER_LIMIT in wrangler.jsonc).
 * A captcha check would belong at the top of this function.
 */
export async function createOrder(raw: unknown, waitUntil: (p: Promise<unknown>) => void, ip: string | null = null): Promise<CreateOrderResult> {
  if (!(await withinLimit(ip))) return { ok: false, tooManyRequests: true };
  const bank = bankTransfer();
  const parsed = parseCheckout(raw, { bankTransfer: bank !== null });
  if (!parsed.ok) return parsed;
  const input = parsed.value;

  // The same checkout sent again (its answer got lost on the way): that order counts, nothing is placed twice.
  const earlier = input.key ? await getOrderByPublicId(env.DB, input.key) : null;
  if (earlier) return alreadyPlaced(earlier, input);

  // Prices and names always come from D1, never from the browser. Drafts, archived products and
  // archived variants can't be ordered.
  const [variants, texts] = await Promise.all([
    orderableVariants(env.DB, input.items.map((i) => i.variantId), visibility),
    currentTexts(),
  ]);
  if (input.items.some((i) => !variants.has(i.variantId))) return { ok: false, errors: { items: 'items' } };
  const items = input.items.map((i) => {
    const { variantId, productId, name, optionLabel, priceCents } = variants.get(i.variantId)!;
    return { variantId, productId, name, optionLabel, unitPriceCents: priceCents, quantity: i.quantity };
  });

  // The customer agreed to the total on the page. If a price changed since, they see the new one first.
  const total = items.reduce((sum, i) => sum + i.unitPriceCents * i.quantity, 0);
  if (input.shownTotalCents !== null && input.shownTotalCents !== total) return { ok: false, priceChanged: true };

  let placed: { id: number; publicId: string; reference: string };
  try {
    // Every catalog variant has a stock row, so there is no starting stock to pass.
    placed = await insertOrder(env.DB, { ...input, items, freeShipping: isFreeShipping(total, texts.shipping.freeOver) }, {}, input.key ?? undefined);
  } catch (e) {
    // The save can go through although D1 reports a lost connection, and the same checkout can arrive twice at once.
    const saved = input.key ? await getOrderByPublicId(env.DB, input.key).catch(() => null) : null;
    if (saved) {
      // With a lost connection nobody has sent the emails yet; otherwise the other request does.
      if (!(e instanceof OutOfStockError) && !/UNIQUE constraint/.test(String((e as Error)?.message ?? e))) waitUntil(sendOrderEmails(saved.id, bank, texts));
      return alreadyPlaced(saved, input);
    }
    if (e instanceof OutOfStockError) return { ok: false, outOfStock: e.variantIds.map((id) => itemTitle(variants.get(id)!)) };
    throw e;
  }

  waitUntil(sendOrderEmails(placed.id, bank, texts));
  return { ok: true, publicId: placed.publicId, reference: placed.reference };
}

/** The site's texts and the free shipping amount; the originals if they can't be read, as on the pages. */
async function currentTexts(): Promise<SiteTexts> {
  const saved = await readTexts(env.DB).catch((e) => {
    console.error('Reading the site texts failed; using the originals:', e);
    return new Map<string, string>();
  });
  return siteTexts(saved);
}

async function withinLimit(ip: string | null): Promise<boolean> {
  try {
    return (await env.ORDER_LIMIT.limit({ key: clientKey(ip) })).success;
  } catch (e) {
    // A real order matters more than the limit.
    console.error('The order limit could not be checked:', e);
    return true;
  }
}

function alreadyPlaced(order: Order, input: CheckoutInput): CreateOrderResult {
  const lines = (items: { variantId: string; quantity: number }[]) => items.map((i) => `${i.variantId} ${i.quantity}`).sort().join();
  const details = (o: Omit<CheckoutInput, 'items' | 'key' | 'shownTotalCents'>) =>
    JSON.stringify([o.customerName, o.phone, o.email, o.city, o.deliveryMethod, o.deliveryDetails, o.customerNote, o.paymentMethod]);
  const changed = lines(order.items) !== lines(input.items) ? 'items' : details(order) !== details(input) ? 'details' : undefined;
  return { ok: true, publicId: order.publicId, reference: order.reference, ...(changed && { changed }) };
}

async function sendOrderEmails(orderId: number, bank: ReturnType<typeof bankTransfer>, texts: SiteTexts) {
  const order = await getOrder(env.DB, orderId);
  if (!order) return;
  let emails = orderEmails(order, { from: env.EMAIL_FROM, notify: env.SHOP_NOTIFY_EMAIL }, bank, texts.email);
  if (order.email && (await recentOrdersByEmail(env.DB, order.email).catch(() => 0)) > CUSTOMER_EMAILS_PER_DAY) {
    emails = emails.filter((e) => e.to !== order.email || e.to === env.SHOP_NOTIFY_EMAIL);
    console.warn(`${order.reference}: no customer email, that address already got ${CUSTOMER_EMAILS_PER_DAY} in a day`);
  }
  if (!env.RESEND_API_KEY) {
    // In `astro dev` without a key, show what would have been sent. Never log customer data in production.
    if (import.meta.env.DEV) for (const e of emails) console.info(`[dev] Email not sent (no RESEND_API_KEY):\n${JSON.stringify(e, null, 2)}`);
    else console.warn(`RESEND_API_KEY is not set; no emails sent for ${order.reference}`);
    return;
  }
  // The order is already saved, so a failed email is only logged (visible in Workers observability).
  for (const r of await Promise.allSettled(emails.map((e) => deliver(env.RESEND_API_KEY, e)))) {
    if (r.status === 'rejected') console.error(`Email for ${order.reference} failed:`, r.reason);
  }
}
