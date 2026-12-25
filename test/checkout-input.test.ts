import { describe, expect, it } from 'vitest';
import { bg } from '../src/i18n/bg';
import { formatBgPhone, MAX_ORDER_PIECES, normalizeBgPhone, parseCheckout } from '../src/lib/checkout-input';

describe('normalizeBgPhone', () => {
  it.each([
    ['0888 123 456', '+359888123456'],
    ['+359 888 123 456', '+359888123456'],
    ['00359-888-123-456', '+359888123456'],
    ['(02) 123 4567', '+35921234567'],
    ['032 123 456', '+35932123456'],
  ])('accepts %s', (input, out) => expect(normalizeBgPhone(input)).toBe(out));

  it.each(['', '888123456', '+44 7700 900123', '0888 123 45', '0888 123 4567 8', '0088812345', 'abc'])(
    'rejects %j',
    (input) => expect(normalizeBgPhone(input)).toBeNull(),
  );

  it('formats for display', () => {
    expect(formatBgPhone('+359888123456')).toBe('0888 123 456');
    expect(formatBgPhone('+35921234567')).toBe('02 123 4567');
    expect(formatBgPhone('+35932123456')).toBe('032123456');
  });
});

describe('parseCheckout', () => {
  const valid = {
    name: 'Иван Иванов',
    phone: '0888123456',
    city: 'София',
    deliveryMethod: 'office',
    office: 'Еконт Лозенец',
    items: [{ id: 'a', qty: 1 }, { id: 'a', qty: 2 }],
  };

  it('defaults to cash on delivery and merges duplicate lines', () => {
    const r = parseCheckout(valid, { bankTransfer: false });
    expect(r.ok && r.value).toMatchObject({ paymentMethod: 'cod', email: null, items: [{ variantId: 'a', quantity: 3 }] });
  });

  it('rejects bank transfer when it is switched off', () => {
    expect(parseCheckout({ ...valid, paymentMethod: 'bank_transfer' }, { bankTransfer: false })).toEqual({
      ok: false,
      errors: { paymentMethod: 'choice' },
    });
    expect(parseCheckout({ ...valid, paymentMethod: 'bank_transfer' }, { bankTransfer: true }).ok).toBe(true);
  });

  it('requires the field that matches the delivery method', () => {
    const r = parseCheckout({ ...valid, deliveryMethod: 'address' }, { bankTransfer: false });
    expect(r).toEqual({ ok: false, errors: { address: 'required' } });
  });

  it('reports bad phone, email and items', () => {
    const r = parseCheckout({ ...valid, phone: '12345', email: 'x@', items: [{ id: 'a', qty: 0 }] }, { bankTransfer: false });
    expect(r).toEqual({ ok: false, errors: { phone: 'phone', email: 'email', items: 'items' } });
  });

  const errorsOf = (over: object) => {
    const r = parseCheckout({ ...valid, ...over }, { bankTransfer: false });
    return r.ok ? {} : r.errors;
  };

  it.each(['ivan@abv.bg,', 'ivan@abv..bg', '<a@b.bg>', 'a,b@c.bg', 'ivan@abv.bg.', '.ivan@abv.bg', 'ivan.@abv.bg', 'иван@abv.bg', 'a b@c.bg'])(
    'refuses the address %s, which the mail service would refuse',
    (email) => expect(errorsOf({ email })).toEqual({ email: 'email' }),
  );
  it.each(['ivan@abv.bg', 'Ivan.Ivanov+knives@mail.example.com', "o'neil_1@a-b.co.uk"])('accepts the address %s', (email) =>
    expect(errorsOf({ email })).toEqual({}),
  );

  it('turns line breaks and control characters in one-line fields into spaces', () => {
    const r = parseCheckout({ ...valid, name: 'Иван\r\n\r\nСпечелихте', city: 'София\u2028x', note: 'ред 1\nред 2' }, { bankTransfer: false });
    expect(r.ok && r.value).toMatchObject({ customerName: 'Иван Спечелихте', city: 'София x', customerNote: 'ред 1\nред 2' });
  });

  it('takes at most 20 pieces in one order and never lowers a quantity silently', () => {
    expect(MAX_ORDER_PIECES).toBe(20);
    expect(bg.checkout.errors.tooMany).toContain('{n}'); // filled in by the checkout page
    expect(errorsOf({ items: [{ id: 'a', qty: 20 }] })).toEqual({});
    expect(errorsOf({ items: [{ id: 'a', qty: 120 }] })).toEqual({ items: 'tooMany' });
    expect(errorsOf({ items: [{ id: 'a', qty: 11 }, { id: 'a', qty: 10 }] })).toEqual({ items: 'tooMany' });
    expect(errorsOf({ items: Array.from({ length: 51 }, (_, i) => ({ id: `v${i}`, qty: 1 })) })).toEqual({ items: 'tooMany' });
  });
});
