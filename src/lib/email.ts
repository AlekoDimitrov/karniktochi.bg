// Order emails, sent through the Resend HTTP API. All text is Bulgarian.
import { formatPrice } from './format';
import { formatBgPhone } from './checkout-input';
import { itemTitle, type Order } from './orders';
import type { BankDetails } from './config';
import { bg } from '../i18n/bg';
import { SITE_URL } from './site-url';
import type { SiteTexts } from './texts';

export type Email = { from: string; to: string; subject: string; text: string; html: string; replyTo?: string; fallbackSubject?: string };

/** The mail service refused an email. Holds only its status and error name: its message can repeat the customer's address. */
export class EmailRefusedError extends Error {
  constructor(public status: number, name: string) {
    super(`Resend ${status}: ${name}`);
  }
}

/**
 * Sends an email. One with a `fallbackSubject` (the shop's) is tried again without anything the customer typed in its
 * headers if the service refuses it, so a strange name or address can't cost the shop its notification.
 */
export async function deliver(apiKey: string, email: Email) {
  try {
    await sendEmail(apiKey, email);
  } catch (e) {
    if (!email.fallbackSubject || !(e instanceof EmailRefusedError) || (e.status !== 400 && e.status !== 422)) throw e;
    await sendEmail(apiKey, { ...email, subject: email.fallbackSubject, replyTo: undefined });
  }
}

export async function sendEmail(apiKey: string, email: Email) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: email.from,
      to: [email.to],
      subject: email.subject,
      text: email.text,
      html: email.html,
      reply_to: email.replyTo,
    }),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { name?: unknown } | null;
    throw new EmailRefusedError(res.status, typeof body?.name === 'string' ? body.name.slice(0, 60) : 'unknown error');
  }
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const deliveryLine = (o: Order) =>
  `${o.deliveryMethod === 'office' ? 'До офис на куриер' : 'До адрес'}: ${o.city}, ${o.deliveryDetails}`;

// The customer's email goes to whatever address was typed, so it must not carry a stranger's advert or link: a name
// that isn't plainly a name is left out, and so are delivery details with a web address in them.
const PLAIN_NAME = /^[\p{L}\p{M}\s.'’-]{1,60}$/u;
export const HAS_LINK = /:\/\/|www\.|[a-z0-9-]\.[a-z]{2,}|\.(бг|ею|рф)(?!\p{L})/iu;
export const greeting = (hello: string, name: string) => (PLAIN_NAME.test(name) && !HAS_LINK.test(name) ? `${hello}, ${name},` : `${hello},`);
const customerDeliveryLine = (o: Order) =>
  HAS_LINK.test(o.city + ' ' + o.deliveryDetails) ? `Доставка: ${o.deliveryMethod === 'office' ? 'до офис на куриер' : 'до адрес'}` : deliveryLine(o);
const paymentLine = (o: Order) => (o.paymentMethod === 'cod' ? 'Наложен платеж' : 'Банков превод');
const itemLines = (o: Order) =>
  o.items.map((i) => `${i.quantity} × ${itemTitle(i)} — ${formatPrice(i.unitPriceCents * i.quantity)}`);

const bankLines = (o: Order, bank: BankDetails) => [
  `Получател: ${bank.holder}`,
  `IBAN: ${bank.iban}`,
  ...(bank.bic ? [`BIC: ${bank.bic}`] : []),
  `Сума: ${formatPrice(o.totalCents)}`,
  `Основание за плащане: ${o.reference}`,
];

/** Plain-text paragraphs (blank-line separated) to a simple HTML email. Only addresses of this site become links. */
export function toHtml(paragraphs: string[][]) {
  const line = (s: string) => esc(s).split(' ').map((w) => (w.startsWith(`${SITE_URL}/`) ? `<a href="${w}">${w}</a>` : w)).join(' ');
  return paragraphs.map((lines) => `<p>${lines.map(line).join('<br>')}</p>`).join('\n');
}

export function customerEmail(o: Order, bank: BankDetails | null, t: SiteTexts['email'] = bg.email) {
  const fill = (s: string) => s.replaceAll('{number}', o.reference).replaceAll('{phone}', formatBgPhone(o.phone));
  const paras = [
    [greeting(t.greeting, o.customerName)],
    [fill(t.thanks)],
    [fill(t.call)],
    ['Поръчани продукти:', ...itemLines(o), `Общо: ${formatPrice(o.totalCents)} (${o.freeShipping ? 'с безплатна доставка' : 'без доставката'})`],
    [customerDeliveryLine(o), `Плащане: ${paymentLine(o)}`],
    ...(o.paymentMethod === 'bank_transfer' && bank
      ? [[fill(t.bank), ...bankLines(o, bank)]]
      : []),
    // The law asks for this in writing with every order (чл. 47, т. 8 ЗЗП); without it the 14 days become a year longer (чл. 51).
    t.withdrawal.replaceAll('{conditions}', `${SITE_URL}/vrashtane/`).replaceAll('{link}', `${SITE_URL}/otkaz/?porachka=${o.reference}`).split('\n'),
    ...(t.questions ? [[fill(t.questions)]] : []),
    [t.regards, t.signature],
  ];
  return {
    subject: fill(t.subject),
    text: paras.map((p) => p.join('\n')).join('\n\n'),
    html: toHtml(paras),
  };
}

/** The emails for a new order: one to the shop (if `notify` is set), and one to the customer if they gave an address. */
export function orderEmails(o: Order, cfg: { from: string; notify: string }, bank: BankDetails | null, t?: SiteTexts['email']): Email[] {
  const out: Email[] = [];
  if (cfg.notify) out.push({ from: cfg.from, to: cfg.notify, replyTo: o.email ?? undefined, ...ownerEmail(o) });
  // No Reply-To: the customer's reply goes to the sender address (orders@), which forwards to the shop's mailbox.
  if (o.email) out.push({ from: cfg.from, to: o.email, ...customerEmail(o, bank, t) });
  return out;
}

export function ownerEmail(o: Order) {
  const paras = [
    [`Нова поръчка ${o.reference} — ${formatPrice(o.totalCents)}`],
    [
      `Клиент: ${o.customerName}`,
      `Телефон: ${formatBgPhone(o.phone)}`,
      ...(o.email ? [`Имейл: ${o.email}`] : []),
    ],
    [deliveryLine(o), `Плащане: ${paymentLine(o)}`, ...(o.freeShipping ? ['Безплатна доставка: куриера плаща магазинът.'] : [])],
    itemLines(o),
    ...(o.customerNote ? [[`Бележка от клиента: ${o.customerNote}`]] : []),
    ['Обадете се на клиента и сменете статуса в /admin.'],
  ];
  const html =
    toHtml(paras) + `<p><a href="tel:${esc(o.phone)}">Обади се на ${esc(formatBgPhone(o.phone))}</a></p>`;
  return {
    subject: `Нова поръчка ${o.reference} — ${o.customerName}, ${formatPrice(o.totalCents)}`,
    fallbackSubject: `Нова поръчка ${o.reference}`,
    text: paras.map((p) => p.join('\n')).join('\n\n'),
    html,
  };
}
