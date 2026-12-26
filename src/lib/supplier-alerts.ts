// Tells the owner by email when a supplier check fails (the cron trigger, src/worker.ts), and lists the same problems in
// /admin/supplier/. Each problem (a site, or a product's
// page) is emailed once, again after a week if it lasts. Nothing in the shop is changed by it.
import { deliver, toHtml } from './email';
import { FAILURE_LIMIT, SUPPLIERS, supplierOf, GAMA_ELIT, type Supplier } from './supplier';
import { SITE_URL } from './site-url';

export type Problem = { keys: string[]; text: string };

/** Every page is read at least twice in this time, so a supplier without any reading in it was not checked at all. */
export const OVERDUE_HOURS = 24;
const REMIND_DAYS = 7;
const NAMES_MAX = 10;

type Row = { id: string; name: string; url: string; failures: number; no_price: number; checked_at: string | null; created_at: string };

/** What is wrong with the checks now. `gaveUp` is the supplier whose check has just stopped because its site can't be read. */
export async function supplierProblems(db: D1Database, gaveUp?: Supplier, now = Date.now()): Promise<Problem[]> {
  const { results } = await db
    .prepare("SELECT p.id, p.name, l.url, l.failures, l.no_price, l.checked_at, p.created_at FROM supplier_links l JOIN products p ON p.id = l.product_id WHERE p.status != 'archived' ORDER BY p.name")
    .all<Row>();
  const problems: Problem[] = [];
  for (const supplier of SUPPLIERS) {
    const rows = results.filter((r) => (supplierOf(r.url) ?? GAMA_ELIT) === supplier);
    if (!rows.length) continue;
    const list = (some: Row[]) => some.slice(0, NAMES_MAX).map((r) => r.name).join('; ') + (some.length > NAMES_MAX ? `; and ${some.length - NAMES_MAX} more` : '');
    if (gaveUp === supplier) {
      problems.push({ keys: [`down:${supplier.host}`], text: `The last check of ${supplier.name} stopped: their site didn’t answer, or its pages look different now. It is tried again at the next check.` });
    }
    // Before the first check of all, the time counts from when the first product was added.
    const last = rows.reduce((max, r) => (r.checked_at && r.checked_at > max ? r.checked_at : max), '') || rows.map((r) => r.created_at).sort()[0];
    if (now - Date.parse(last) > OVERDUE_HOURS * 3_600_000) {
      problems.push({ keys: [`overdue:${supplier.host}`], text: `${supplier.name} has not been checked for more than ${OVERDUE_HOURS} hours. The automatic check is not running.` });
    }
    const unread = rows.filter((r) => r.failures >= FAILURE_LIMIT);
    if (unread.length) problems.push({ keys: unread.map((r) => `unread:${r.id}`), text: `${supplier.name}: ${unread.length} of ${rows.length} pages can’t be read, ${FAILURE_LIMIT} or more checks in a row: ${list(unread)}.` });
    const noPrice = rows.filter((r) => r.no_price >= FAILURE_LIMIT);
    if (noPrice.length) problems.push({ keys: noPrice.map((r) => `price:${r.id}`), text: `${supplier.name}: ${noPrice.length} of ${rows.length} pages show no price, ${FAILURE_LIMIT} or more checks in a row, so your price can’t follow theirs: ${list(noPrice)}.` });
  }
  return problems;
}

/** Whether some of these are problems the owner has not been told about (in the last week, or day if it had gone away). */
async function isNews(db: D1Database, keys: string[]) {
  const { results } = await db
    .prepare(`SELECT key FROM supplier_alerts WHERE sent_at > strftime('%Y-%m-%dT%H:%M:%SZ', 'now', CASE WHEN open THEN '-${REMIND_DAYS} days' ELSE '-1 day' END)`)
    .all<{ key: string }>();
  const told = new Set(results.map((r) => r.key));
  return keys.some((k) => !told.has(k));
}

export async function sendSupplierAlerts(env: Pick<Env, 'DB' | 'RESEND_API_KEY' | 'EMAIL_FROM' | 'SHOP_NOTIFY_EMAIL'>, supplier: Supplier, gaveUp: boolean, send = deliver) {
  try {
    const problems = await supplierProblems(env.DB, gaveUp ? supplier : undefined);
    // Whether a site is down is only known for the one just checked.
    const keys = problems.flatMap((p) => p.keys);
    const seen = JSON.stringify([...keys, ...SUPPLIERS.filter((s) => s !== supplier).map((s) => `down:${s.host}`)]);
    const tell = await isNews(env.DB, keys);
    await env.DB.prepare('UPDATE supplier_alerts SET open = 0 WHERE key NOT IN (SELECT value FROM json_each(?))').bind(seen).run();
    if (!tell) return;
    if (!env.RESEND_API_KEY || !env.SHOP_NOTIFY_EMAIL) return console.error('Supplier alert not sent, no email set up:', keys.join(', '));
    const paragraphs = [
      ...problems.map((p) => [p.text]),
      ['Until this is solved, the prices and stock of these products stay as they are in your shop. Please look at the supplier’s page yourself before you confirm an order.'],
      ['All checks:', `${SITE_URL}/admin/supplier/`],
    ];
    await send(env.RESEND_API_KEY, {
      from: env.EMAIL_FROM, to: env.SHOP_NOTIFY_EMAIL, subject: 'Supplier check: a problem needs your attention',
      text: paragraphs.map((lines) => lines.join('\n')).join('\n\n'), html: toHtml(paragraphs),
    });
    // Only after it went out, so a failed email is tried again at the next check.
    await env.DB
      .prepare(
        `INSERT INTO supplier_alerts (key, sent_at) SELECT value, strftime('%Y-%m-%dT%H:%M:%SZ', 'now') FROM json_each(?) WHERE true
         ON CONFLICT (key) DO UPDATE SET sent_at = excluded.sent_at, open = 1`,
      )
      .bind(JSON.stringify(keys))
      .run();
  } catch (e) {
    console.error('Supplier alert failed:', e);
  }
}
