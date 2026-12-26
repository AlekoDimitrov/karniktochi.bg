// The online withdrawal function (чл. 52а ЗЗП), with a real D1 and the mail service replaced.
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ env: {} as Record<string, unknown> }));
vi.mock('cloudflare:workers', () => ({ env: h.env }));

import { bg } from '../src/i18n/bg';
import { legalOriginals } from '../src/i18n/legal';
import { insertOrder } from '../src/lib/orders';
import { siteTexts } from '../src/lib/texts';
import {
  countOpenWithdrawals, getWithdrawal, listWithdrawals, nextSteps, orderIdFrom, ordersWithWithdrawal, parseWithdrawal, resendAcknowledgement,
  retryAcknowledgements, setWithdrawalDone, submittedAt, submitWithdrawal,
} from '../src/lib/withdrawal';
import { addProduct, order, variantIds } from './catalog-fixtures';
import { freshDb } from './d1';

let db: D1Database;
let emails: { to: string[]; subject: string; text: string; html: string }[];
let waiting: Promise<unknown>[];
let mailWorks: boolean;
let allowed: boolean;
beforeEach(async () => {
  ({ db } = await freshDb());
  [emails, waiting, mailWorks, allowed] = [[], [], true, true];
  Object.assign(h.env, {
    DB: db, EMAIL_FROM: 'orders@example.test', SHOP_NOTIFY_EMAIL: 'shop@example.test', RESEND_API_KEY: 'test',
    ORDER_LIMIT: { limit: async () => ({ success: allowed }) },
  });
  vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
    if (!mailWorks) return Response.json({ name: 'down' }, { status: 500 });
    emails.push(JSON.parse(init.body));
    return Response.json({});
  });
});
afterEach(async () => {
  await Promise.allSettled(waiting);
  vi.unstubAllGlobals();
});

const KEY = 'cd'.repeat(16);
const input = { name: 'Иван Петров', orderRef: 'KT-00001', items: '', email: 'ivan@example.test' };
const send = async (over: object = {}, key = KEY) => {
  const ok = await submitWithdrawal({ ...input, ...over }, key, (p) => waiting.push(p));
  await Promise.all(waiting);
  return ok;
};
const form = (over: Record<string, string> = {}) => {
  const f = new FormData();
  for (const [k, v] of Object.entries({ ...input, ...over })) f.set(k, v);
  return f;
};
const customers = () => emails.filter((e) => e.to[0] !== 'shop@example.test');

describe('the statement', () => {
  it('needs only a name, something that identifies the order, and an email', () => {
    expect(parseWithdrawal(form()).errors).toEqual({});
    expect(parseWithdrawal(form({ orderRef: 'поръчка от 3 декември, 0888 123 456' })).errors).toEqual({});
    expect(parseWithdrawal(new FormData()).errors).toEqual({ name: 'required', orderRef: 'required', email: 'required' });
    expect(parseWithdrawal(form({ email: 'ivan@', items: 'вижте www.reklama.bg', name: 'а'.repeat(101) })).errors).toEqual({ email: 'email', items: 'link', name: 'tooLong' });
    expect(parseWithdrawal(form({ items: 'Global G-2 нож на готвача 20 см,\r\nYaxell 25.5 см' }))).toMatchObject({ errors: {}, value: { items: 'Global G-2 нож на готвача 20 см, Yaxell 25.5 см' } });
  });

  it('finds the order in the usual ways of writing its number', () => {
    for (const s of ['KT-00012', 'kt 12', 'КТ-00012', '12', '№12']) expect(orderIdFrom(s), s).toBe(12);
    for (const s of ['', 'KT-', '0', 'от 12 май', '0888123456789']) expect(orderIdFrom(s), s).toBeNull();
  });
});

describe('sending it', () => {
  it('saves it and emails a confirmation with its content, date and time', async () => {
    expect(await send({ items: 'Global G-2' })).toBe(true);
    const w = (await getWithdrawal(db, KEY))!;
    expect(w).toMatchObject({ ...input, items: 'Global G-2', orderId: null });
    expect(w.acknowledgedAt).not.toBeNull();
    const [mail] = customers();
    expect(mail.to).toEqual(['ivan@example.test']);
    for (const part of ['Иван Петров', 'KT-00001', 'Global G-2', 'ivan@example.test', bg.withdrawal.statement, submittedAt(w)]) expect(mail.text).toContain(part);
    expect(emails.find((e) => e.to[0] === 'shop@example.test')!.text).toContain('няма поръчка с такъв номер');
  });

  it('shows the time in Sofia', () => {
    expect(submittedAt({ createdAt: '2026-12-26T22:30:00Z' })).toBe('27.12.2026, 00:30 ч.');
  });

  it('counts once when the button is pressed twice', async () => {
    await send();
    await send();
    expect(await listWithdrawals(db)).toHaveLength(1);
    expect(customers()).toHaveLength(1);
  });

  it('is refused only when one visitor sends too many, and then says so', async () => {
    allowed = false;
    expect(await send()).toBe(false);
    expect(await listWithdrawals(db)).toHaveLength(0);
  });

  it('goes through when the limit can’t be checked', async () => {
    h.env.ORDER_LIMIT = { limit: async () => { throw new Error('down'); } };
    expect(await send()).toBe(true);
  });

  it('stays saved when the mail service fails; the confirmation goes out at the next try, once', async () => {
    mailWorks = false;
    expect(await send()).toBe(true);
    expect((await getWithdrawal(db, KEY))!.acknowledgedAt).toBeNull();
    mailWorks = true;
    await retryAcknowledgements();
    await retryAcknowledgements();
    expect(customers()).toHaveLength(1);
    expect((await getWithdrawal(db, KEY))!.acknowledgedAt).not.toBeNull();
  });

  it('can’t be used to flood somebody’s mailbox', async () => {
    for (let i = 0; i < 7; i++) await send({}, String(i).repeat(32));
    expect(customers()).toHaveLength(5);
    expect(await listWithdrawals(db)).toHaveLength(7);
  });
});

it('the admin sees the matching order, what is open and what is done', async () => {
  const [knife] = await variantIds(db, await addProduct(db, { name: 'Гюто' }, [{ optionValue: '210', sku: null, priceCents: 10000, stock: 10 }]));
  const { id } = await insertOrder(db, order([[knife, 1]]), {});
  await send({ orderRef: `кт ${id}` });
  const [w] = await listWithdrawals(db);
  expect(w.order).toMatchObject({ reference: 'KT-00001', status: 'new' });
  expect(await ordersWithWithdrawal(db, [id, 99])).toEqual(new Set([id]));
  expect(await countOpenWithdrawals(db)).toBe(1);
  await setWithdrawalDone(db, w.id, true);
  expect(await countOpenWithdrawals(db)).toBe(0);
  // The order itself is only changed by the owner.
  expect((await listWithdrawals(db))[0].order!.status).toBe('new');
  expect(await resendAcknowledgement(999)).toBe(false);
});

describe('what the law asks for', () => {
  it('its words, which the admin can’t change', () => {
    const t = siteTexts(new Map([['withdrawal.link', 'Връщане'], ['withdrawal.confirm', 'Изпрати']]));
    expect(t.withdrawal.link).toBe('Откажете се от договора тук');
    expect(t.withdrawal.confirm).toBe('Потвърждавам отказа');
  });

  it('a link on every page, on the returns page, after an order and in the text of the returns page', () => {
    for (const f of ['src/components/Footer.astro', 'src/components/LegalPage.astro', 'src/pages/porachka/blagodarim/index.astro']) {
      expect(readFileSync(f, 'utf8'), f).toMatch(/\/otkaz\/[^\n]*\{bg\.withdrawal\.link\}/);
    }
    expect(JSON.stringify(legalOriginals.returns.sections)).toContain(bg.withdrawal.link);
  });

  it('never sends the customer to an address that isn’t filled in', () => {
    expect(nextSteps(siteTexts(new Map())).join()).not.toMatch(/[[{]/);
    expect(nextSteps(siteTexts(new Map([['company.returnsAddress', 'ул. Тест 1']]))).join()).toContain('ул. Тест 1');
  });
});
