import { afterEach, describe, expect, it, vi } from 'vitest';
import { deliver, orderEmails } from '../src/lib/email';
import { formatPrice } from '../src/lib/format';
import type { Order } from '../src/lib/orders';

const order = (over: Partial<Order> = {}): Order => ({
  id: 7,
  publicId: '0'.repeat(32),
  reference: 'KT-00007',
  status: 'new',
  customerName: 'Иван <Иванов>',
  phone: '+359888123456',
  email: 'ivan@example.test',
  city: 'Варна',
  deliveryMethod: 'address',
  deliveryDetails: 'ул. Морска 5, ет. 2',
  customerNote: 'Звънете след 17 ч.',
  paymentMethod: 'bank_transfer',
  totalCents: 40800,
  freeShipping: false,
  internalNote: '',
  createdAt: '2026-10-29T10:00:00Z',
  updatedAt: '2026-10-29T10:00:00Z',
  items: [
    { variantId: 'v1', productId: 'gyuto', name: 'Шибата Гюто', optionLabel: 'Дължина: 240 мм', unitPriceCents: 21900, quantity: 1 },
    { variantId: 'v2', productId: 'gyuto', name: 'Шибата Гюто', optionLabel: 'Дължина: 210 мм', unitPriceCents: 18900, quantity: 1 },
  ],
  ...over,
});
const cfg = { from: 'Карник Точи <orders@karniktochi.com>', notify: 'team@karniktochi.com' };
const bank = { iban: 'BG80BNBG96611020345678', bic: 'BNBGBGSF', holder: 'Карник ЕООД' };

describe('order emails', () => {
  it('sends one to the shop and one to the customer, each replying to the other', () => {
    const [shop, customer] = orderEmails(order(), cfg, bank);
    expect(shop).toMatchObject({ from: cfg.from, to: 'team@karniktochi.com', replyTo: 'ivan@example.test' });
    expect(customer).toMatchObject({ from: cfg.from, to: 'ivan@example.test' });
    expect(customer.replyTo).toBeUndefined(); // replies go to the sender, orders@
    expect(customer.subject).toBe('Поръчка KT-00007 е приета — Карник Точи');
  });

  it('tells the customer the order is accepted, and calls only to arrange delivery', () => {
    const [, customer] = orderEmails(order(), cfg, bank);
    expect(customer.text).toContain('Благодарим ви за поръчката! Тя е получена и приета. Номерът ѝ е KT-00007.');
    expect(customer.text).toContain('за да уточним доставката.');
    expect(customer.subject + customer.text + customer.html).not.toMatch(/потвър/i);
  });

  it('names each size, the delivery address and, for bank transfer, the account and reference', () => {
    const [shop, customer] = orderEmails(order(), cfg, bank);
    for (const e of [shop, customer]) {
      expect(e.text).toContain(`1 × Шибата Гюто (Дължина: 240 мм) — ${formatPrice(21900)}`);
      expect(e.text).toContain('До адрес: Варна, ул. Морска 5, ет. 2');
      expect(e.text).toContain('Плащане: Банков превод');
    }
    expect(customer.text).toContain('IBAN: BG80BNBG96611020345678');
    expect(customer.text).toContain('Основание за плащане: KT-00007');
    expect(shop.text).toContain('Бележка от клиента: Звънете след 17 ч.');
  });

  it('escapes what the customer typed in the HTML', () => {
    const [shop] = orderEmails(order(), cfg, bank);
    expect(shop.html).toContain('Иван &lt;Иванов&gt;');
    expect(shop.html).not.toContain('<Иванов>');
  });

  it('sends only the shop email without a customer address, and no bank details for cash on delivery', () => {
    const emails = orderEmails(order({ email: null, paymentMethod: 'cod' }), cfg, bank);
    expect(emails.map((e) => e.to)).toEqual(['team@karniktochi.com']);
    expect(emails[0].replyTo).toBeUndefined();
    const [, customer] = orderEmails(order({ paymentMethod: 'cod' }), cfg, bank);
    expect(customer.text).not.toContain('IBAN');
  });

  it('sends only the customer email when no shop address is set', () => {
    expect(orderEmails(order(), { ...cfg, notify: '' }, null).map((e) => e.to)).toEqual(['ivan@example.test']);
  });

  it('keeps a stranger’s advert out of the customer email, and shows it to the shop', () => {
    const o = order({ customerName: 'СПЕЧЕЛИХТЕ https://evil.test/win', deliveryDetails: 'виж www.evil.test' });
    const [shop, customer] = orderEmails(o, cfg, bank);
    expect(customer.text + customer.html + customer.subject).not.toMatch(/evil|СПЕЧЕЛИХТЕ/);
    expect(customer.text).toContain('Здравейте,\n');
    expect(shop.text).toContain('виж www.evil.test');
    const [, usual] = orderEmails(order({ customerName: 'Анна-Мария О’Нийл' }), cfg, bank);
    expect(usual.text).toContain('Здравейте, Анна-Мария О’Нийл,');
    expect(usual.text).toContain('ул. Морска 5, ет. 2');
  });
});

describe('a refused email', () => {
  afterEach(() => vi.unstubAllGlobals());
  const refuse = (...statuses: number[]) => {
    const spy = vi.fn(async (_url: string, _init: { body: string }) => {
      const status = statuses.shift() ?? 200;
      return Response.json({ name: 'validation_error', message: 'Bad address ivan@example.test' }, { status });
    });
    vi.stubGlobal('fetch', spy);
    return () => spy.mock.calls.map((c) => JSON.parse(c[1].body) as { subject: string; reply_to?: string; to: string[] });
  };

  it('sends the shop’s email again without what the customer typed in its headers', async () => {
    const sent = refuse(422);
    await deliver('test', orderEmails(order(), cfg, bank)[0]);
    expect(sent()).toHaveLength(2);
    expect(sent()[1]).toMatchObject({ to: ['team@karniktochi.com'], subject: 'Нова поръчка KT-00007' });
    expect(sent()[1].reply_to).toBeUndefined();
  });

  it('does not repeat the customer’s email, and keeps the address out of the error', async () => {
    const sent = refuse(422);
    const error = await deliver('test', orderEmails(order(), cfg, bank)[1]).catch((e: Error) => e.message);
    expect(error).toBe('Resend 422: validation_error');
    expect(sent()).toHaveLength(1);
  });
});
