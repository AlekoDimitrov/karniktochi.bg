// The online withdrawal function (чл. 52а ЗЗП): the customer fills in a short statement on /otkaz/, sees it again and
// presses "Потвърждавам отказа". It is saved with its time, and a confirmation with its content, date and time is
// emailed at once. No statement is ever refused because of the order number or the date: whether it is in time is for
// the owner to judge in /admin/withdrawals/, and the page never tells a stranger whether an order exists.
import { env } from 'cloudflare:workers';
import { isEmail } from './checkout-input';
import { clientKey } from './client-key';
import { deliver, greeting, HAS_LINK, toHtml, type Email } from './email';
import { formatSofiaDateTime } from './format';
import { orderReference, type OrderStatus } from './orders';
import { SITE_URL } from './site-url';
import { readTexts, siteTexts, type SiteTexts } from './texts';

export type WithdrawalInput = { name: string; orderRef: string; items: string; email: string };
export type WithdrawalField = keyof WithdrawalInput;
export type WithdrawalError = 'required' | 'email' | 'link' | 'tooLong';
export type Withdrawal = WithdrawalInput & {
  id: number; publicId: string; orderId: number | null; createdAt: string; acknowledgedAt: string | null; doneAt: string | null;
};

const MAX: Record<WithdrawalField, number> = { name: 100, orderRef: 200, items: 1000, email: 200 };
/** Confirmations to one address in 24 hours, so nobody can flood a stranger's mailbox from here. */
const EMAILS_PER_DAY = 5;

/** The posted fields, cleaned, and what is wrong with them. Everything typed goes into the confirmation, so web addresses are refused. */
export function parseWithdrawal(form: FormData): { value: WithdrawalInput; errors: Partial<Record<WithdrawalField, WithdrawalError>> } {
  const line = (k: WithdrawalField) => String(form.get(k) ?? '').replace(/[\p{Cc}\u2028\u2029]+/gu, ' ').replace(/\s+/g, ' ').trim();
  const value = { name: line('name'), orderRef: line('orderRef'), items: line('items'), email: line('email') };
  const errors: Partial<Record<WithdrawalField, WithdrawalError>> = {};
  for (const k of Object.keys(MAX) as WithdrawalField[]) {
    if (!value[k] && k !== 'items') errors[k] = 'required';
    else if (value[k].length > MAX[k]) errors[k] = 'tooLong';
    else if (k !== 'email' && HAS_LINK.test(value[k])) errors[k] = 'link';
  }
  if (!errors.email && !isEmail(value.email)) errors.email = 'email';
  return { value, errors };
}

/** The order id in "KT-00012", "кт 12" or "12"; null for anything else. */
export function orderIdFrom(ref: string): number | null {
  const n = /^(?:[KК][TТ])?[\s\-–№#]*0*([1-9]\d{0,8})$/iu.exec(ref.trim())?.[1];
  return n ? Number(n) : null;
}

export const isWithdrawalKey = (s: unknown): s is string => typeof s === 'string' && /^[0-9a-f]{32}$/.test(s);
export const newWithdrawalKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

type Row = {
  id: number; public_id: string; order_id: number | null; name: string; order_ref: string; items: string; email: string;
  created_at: string; acknowledged_at: string | null; done_at: string | null;
};
const toWithdrawal = (r: Row): Withdrawal => ({
  id: r.id, publicId: r.public_id, orderId: r.order_id, name: r.name, orderRef: r.order_ref, items: r.items, email: r.email,
  createdAt: r.created_at, acknowledgedAt: r.acknowledged_at, doneAt: r.done_at,
});

export async function getWithdrawal(db: D1Database, publicId: string): Promise<Withdrawal | null> {
  const row = await db.prepare('SELECT * FROM withdrawals WHERE public_id = ?').bind(publicId).first<Row>();
  return row && toWithdrawal(row);
}

/**
 * Saves a confirmed statement and sends its emails in the background. `key` comes from the page, so pressing the button
 * twice saves one. Returns false when this visitor sent too many in a minute.
 */
export async function submitWithdrawal(input: WithdrawalInput, key: string, waitUntil: (p: Promise<unknown>) => void, ip: string | null = null): Promise<boolean> {
  try {
    if (!(await env.ORDER_LIMIT.limit({ key: `withdrawal ${clientKey(ip)}` })).success) return false;
  } catch (e) {
    // The customer's right matters more than the limit.
    console.error('The withdrawal limit could not be checked:', e);
  }
  const row = await env.DB
    .prepare(
      `INSERT INTO withdrawals (public_id, order_id, name, order_ref, items, email)
       VALUES (?, (SELECT id FROM orders WHERE id = ?), ?, ?, ?, ?) ON CONFLICT (public_id) DO NOTHING RETURNING *`,
    )
    .bind(key, orderIdFrom(input.orderRef), input.name, input.orderRef, input.items, input.email)
    .first<Row>();
  if (row) waitUntil(Promise.all([notifyShop(toWithdrawal(row)), acknowledge(toWithdrawal(row))]));
  return true;
}

// ---- Emails --------------------------------------------------------------------------------------------

/** "26.12.2026, 14:05 ч.", Sofia time. */
export const submittedAt = (w: Pick<Withdrawal, 'createdAt'>) => `${formatSofiaDateTime(w.createdAt).replaceAll('/', '.')} ч.`;

/** What the customer does next, on the page and in the email. */
export function nextSteps(t: SiteTexts): string[] {
  const address = t.company.returnsAddress;
  return [
    // Not filled in yet: no address is better than a placeholder.
    ...(address && !address.includes('[') ? [t.withdrawal.send.replaceAll('{address}', address).replaceAll('{phone}', t.footer.phone)] : []),
    t.withdrawal.notReceived,
    t.withdrawal.refund,
  ];
}

/** The statement as sent, line by line. */
export const statementLines = (w: WithdrawalInput, t: SiteTexts['withdrawal']): [string, string][] => [
  [t.name, w.name], [t.orderRef, w.orderRef], [t.itemsShort, w.items || t.whole], [t.email, w.email],
];

export function acknowledgementEmail(w: Withdrawal, t: SiteTexts): Pick<Email, 'subject' | 'text' | 'html'> {
  const paras = [
    [greeting(t.email.greeting, w.name)],
    [t.withdrawal.emailIntro],
    [t.withdrawal.statement, ...statementLines(w, t.withdrawal).map(([k, v]) => `${k}: ${v}`), `${t.withdrawal.submitted}: ${submittedAt(w)}`],
    [t.withdrawal.nextTitle],
    ...nextSteps(t).map((s) => [s]),
    [t.email.regards, t.email.signature],
  ];
  return { subject: t.withdrawal.emailSubject, text: paras.map((p) => p.join('\n')).join('\n\n'), html: toHtml(paras) };
}

async function currentTexts(): Promise<SiteTexts> {
  return siteTexts(await readTexts(env.DB).catch(() => new Map<string, string>()));
}

/** Emails the confirmation the law asks for and records it. On failure the row stays unconfirmed, for the retry and the admin. */
export async function acknowledge(w: Withdrawal): Promise<boolean> {
  try {
    const recent = await env.DB
      .prepare("SELECT COUNT(*) AS n FROM withdrawals WHERE lower(email) = lower(?) AND acknowledged_at > strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-1 day')")
      .bind(w.email).first<number>('n');
    if ((recent ?? 0) >= EMAILS_PER_DAY || !env.RESEND_API_KEY) {
      console.warn(`Withdrawal ${w.id}: confirmation not sent (${env.RESEND_API_KEY ? 'too many to that address today' : 'RESEND_API_KEY is not set'})`);
      return false;
    }
    await deliver(env.RESEND_API_KEY, { from: env.EMAIL_FROM, to: w.email, ...acknowledgementEmail(w, await currentTexts()) });
    await env.DB.prepare("UPDATE withdrawals SET acknowledged_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?").bind(w.id).run();
    return true;
  } catch (e) {
    console.error(`Withdrawal ${w.id}: the confirmation failed:`, e);
    return false;
  }
}

async function notifyShop(w: Withdrawal) {
  if (!env.SHOP_NOTIFY_EMAIL || !env.RESEND_API_KEY) return;
  const paras = [
    ['Клиент се отказа от договора през сайта.'],
    [`Име: ${w.name}`, `Поръчка: ${w.orderRef}${w.orderId ? '' : ' (няма поръчка с такъв номер)'}`, `Продукти: ${w.items || 'цялата поръчка'}`, `Имейл: ${w.email}`, `Подаден: ${submittedAt(w)}`],
    ['Парите се връщат до 14 дни от подаването. Може да се изчака стоката или доказателство, че е изпратена.', `Подробности: ${SITE_URL}/admin/withdrawals/`],
  ];
  const email: Email = {
    from: env.EMAIL_FROM, to: env.SHOP_NOTIFY_EMAIL, replyTo: w.email,
    subject: `Отказ от договор: ${w.orderId ? orderReference(w.orderId) : w.name}`, fallbackSubject: 'Отказ от договор',
    text: paras.map((p) => p.join('\n')).join('\n\n'), html: toHtml(paras),
  };
  await deliver(env.RESEND_API_KEY, email).catch((e) => console.error(`Withdrawal ${w.id}: the shop's email failed:`, e));
}

/** Tries again the confirmations of the last week that didn't go out (the cron trigger, src/worker.ts). */
export async function retryAcknowledgements() {
  const { results } = await env.DB
    .prepare("SELECT * FROM withdrawals WHERE acknowledged_at IS NULL AND created_at > strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-7 days') ORDER BY id LIMIT 20")
    .all<Row>();
  for (const row of results) await acknowledge(toWithdrawal(row));
}

// ---- Admin ---------------------------------------------------------------------------------------------

export type AdminWithdrawal = Withdrawal & {
  order: { reference: string; customerName: string; phone: string; email: string | null; status: OrderStatus; totalCents: number; createdAt: string } | null;
};

/** The newest 200, those still to be handled first. */
export async function listWithdrawals(db: D1Database): Promise<AdminWithdrawal[]> {
  const { results } = await db
    .prepare(
      `SELECT w.*, o.customer_name, o.phone, o.email AS order_email, o.status, o.total_cents, o.created_at AS ordered_at
       FROM withdrawals w LEFT JOIN orders o ON o.id = w.order_id ORDER BY w.done_at IS NOT NULL, w.id DESC LIMIT 200`,
    )
    .all<Row & { customer_name: string; phone: string; order_email: string | null; status: OrderStatus; total_cents: number; ordered_at: string }>();
  return results.map((r) => ({
    ...toWithdrawal(r),
    order: r.order_id === null ? null : {
      reference: orderReference(r.order_id), customerName: r.customer_name, phone: r.phone, email: r.order_email, status: r.status, totalCents: r.total_cents, createdAt: r.ordered_at,
    },
  }));
}

export const countOpenWithdrawals = async (db: D1Database) =>
  (await db.prepare('SELECT COUNT(*) AS n FROM withdrawals WHERE done_at IS NULL').first<number>('n')) ?? 0;

/** Which of these orders have a withdrawal. */
export async function ordersWithWithdrawal(db: D1Database, ids: number[]): Promise<Set<number>> {
  if (!ids.length) return new Set();
  const { results } = await db.prepare('SELECT DISTINCT order_id AS id FROM withdrawals WHERE order_id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(ids)).all<{ id: number }>();
  return new Set(results.map((r) => r.id));
}

export async function setWithdrawalDone(db: D1Database, id: number, done: boolean) {
  await db.prepare(`UPDATE withdrawals SET done_at = ${done ? "strftime('%Y-%m-%dT%H:%M:%SZ', 'now')" : 'NULL'} WHERE id = ?`).bind(id).run();
}

export async function resendAcknowledgement(id: number): Promise<boolean> {
  const row = await env.DB.prepare('SELECT * FROM withdrawals WHERE id = ?').bind(id).first<Row>();
  return row ? acknowledge(toWithdrawal(row)) : false;
}
