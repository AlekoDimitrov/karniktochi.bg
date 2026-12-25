import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { freshDb } from './d1';
import { bg } from '../src/i18n/bg';
import { legalOriginals } from '../src/i18n/legal';
import { cacheControlFor, PAGE_CACHE } from '../src/lib/cache-policy';
import { customerEmail } from '../src/lib/email';
import type { Order } from '../src/lib/orders';
import {
  fieldsOf, legalIds, legalIndex, legalOriginalText, legalPage, LOCKED, ORIGINALS, parseTextsForm, readTexts, saveTexts,
  siteTexts, TEXT_GROUPS, textsVersion, textToLegal, unfilled, type TextGroup,
} from '../src/lib/texts';

let db: D1Database;
let dispose: () => Promise<void>;
beforeEach(async () => ({ db, dispose } = await freshDb()));
afterEach(() => dispose());

const group = (id: string) => TEXT_GROUPS.find((g) => g.id === id)!;
/** The form of a group as the page shows it now, with `change` typed in. */
async function filled(g: TextGroup, change: Record<string, string> = {}, ready = false) {
  const saved = await readTexts(db);
  const fd = new FormData();
  fd.set('version', await textsVersion(g, saved));
  if (g.legal) fd.set(`t.legal.${g.legal}`, saved.get(`legal.${g.legal}`) ?? legalOriginalText(g.legal));
  for (const f of fieldsOf(g)) fd.set(`t.${f.key}`, saved.get(f.key) ?? f.original);
  for (const [k, v] of Object.entries(change)) fd.set(`t.${k}`, v);
  if (ready) fd.set('ready', '1');
  return parseTextsForm(g, fd);
}
const save = async (id: string, change: Record<string, string>, ready = false) => saveTexts(db, group(id), await filled(group(id), change, ready));

describe('site texts', () => {
  it('are the originals until something is saved', async () => {
    expect(siteTexts(await readTexts(db))).toEqual(bg);
  });

  it('can all be edited, each in one group, except the order button the law words', () => {
    const keys = TEXT_GROUPS.flatMap((g) => fieldsOf(g).map((f) => f.key));
    expect(keys.sort()).toEqual([...ORIGINALS.keys()].filter((k) => !LOCKED.has(k)).sort());
    expect(siteTexts(new Map([['checkout.submit', 'Купи']])).checkout.submit).toBe('Поръчка със задължение за плащане');
  });

  it('save only what changed, show it, and forget it when the original comes back', async () => {
    expect(await save('home', { 'hero.title': 'Ново  заглавие', 'home.trust.1': '30 дни връщане' })).toEqual({ ok: true });
    const saved = await readTexts(db);
    expect([...saved.keys()].sort()).toEqual(['hero.title', 'home.trust.1']);
    const t = siteTexts(saved);
    expect(t.hero.title).toBe('Ново заглавие');
    expect(t.home.trust).toEqual([bg.home.trust[0], '30 дни връщане', bg.home.trust[2]]);
    await save('home', { 'hero.title': bg.hero.title });
    expect([...(await readTexts(db)).keys()]).toEqual(['home.trust.1']);
  });

  it('refuse a mistyped {name}, an empty button and a bad email, and save nothing then', async () => {
    const r = await save('cart', { 'thanks.call': 'Ще звъннем на {телефон}', 'cart.checkout': ' ', 'cart.title': 'Кошница' });
    expect(!r.ok && [...r.errors.keys()].sort()).toEqual(['cart.checkout', 'thanks.call']);
    expect(!r.ok && r.errors.get('thanks.call')).toContain('{phone}');
    expect(await save('site', { 'footer.email': 'team@' })).toMatchObject({ ok: false });
    expect((await readTexts(db)).size).toBe(0);
    expect(await save('shop', { 'shop.intro': '' })).toEqual({ ok: true });
  });

  it('let each text of the reviews bar be changed or left out', async () => {
    expect(await save('site', { 'reviews.rating': '★ 4,9 от 5', 'reviews.items.0': '60 отзива', 'reviews.items.1': '' })).toEqual({ ok: true });
    const { rating, items } = siteTexts(await readTexts(db)).reviews;
    expect([rating, ...items.slice(0, 2)]).toEqual(['★ 4,9 от 5', '60 отзива', '']);
  });

  it('are not overwritten from a tab opened before another change', async () => {
    const old = await filled(group('home'), { 'hero.title': 'Старо' });
    await save('home', { 'hero.title': 'Ново' });
    expect(await saveTexts(db, group('home'), old)).toMatchObject({ ok: false, conflict: true });
    expect((await readTexts(db)).get('hero.title')).toBe('Ново');
  });
});

describe('legal pages', () => {
  it('come back from plain text exactly as they were written', () => {
    for (const id of legalIds) expect(textToLegal(legalOriginalText(id))).toEqual(legalOriginals[id].sections);
  });

  it('take plain lines as typed on Windows or a phone: paragraphs, headings, lists', () => {
    expect(textToLegal('Увод\n# Едно\nРед 1\nРед 2\n- а\n• б\n\n- в')).toEqual([
      { heading: '', body: ['Увод'] },
      { heading: 'Едно', body: ['Ред 1', 'Ред 2', ['а', 'б'], ['в']] },
    ]);
  });

  it('show new company details everywhere after one change', async () => {
    await save('company', { 'company.name': 'НОВА ЕООД', 'company.returnsAddress': 'ул. Тестова 1' });
    const saved = await readTexts(db);
    for (const id of ['terms', 'privacy', 'returns'] as const) expect(JSON.stringify(legalPage(saved, id))).toContain('НОВА ЕООД');
    for (const id of legalIds) expect(JSON.stringify(legalPage(saved, id))).not.toMatch(/\{(фирма|ЕИК|адрес|имейл|телефон)/);
    expect(unfilled(group('company'), saved)).toBe(0);
  });

  it('promise no free shipping by default, and can name the amount set in the admin', async () => {
    for (const id of legalIds) expect(JSON.stringify(legalPage(await readTexts(db), id))).not.toMatch(/безплатна/i);
    expect(await save('site', { 'shipping.freeOver': '150' })).toEqual({ ok: true });
    const saved = new Map([...(await readTexts(db)), ['legal.delivery', 'Над {безплатна доставка над} € доставката е безплатна.']]);
    expect(JSON.stringify(legalPage(saved, 'delivery'))).toContain('Над 150 € доставката е безплатна.');
    for (const bad of ['120 €', '99.90', '0', '-5']) expect(await save('site', { 'shipping.freeOver': bad })).toMatchObject({ ok: false });
    expect(await save('site', { 'shipping.freeOver': '' })).toEqual({ ok: true });
  });

  it('become final only when marked so and nothing is left to fill in', async () => {
    expect(legalIndex(await readTexts(db)).every((p) => p.draft)).toBe(true);
    const refused = await save('terms', {}, true);
    expect(!refused.ok && [...refused.errors.keys()]).toEqual(['ready']);
    expect(await save('terms', { 'legal.terms': '# Условия\r\n\r\nВсичко е ясно.' }, true)).toEqual({ ok: true });
    const saved = await readTexts(db);
    expect(legalPage(saved, 'terms')).toMatchObject({ draft: false, sections: [{ heading: 'Условия', body: ['Всичко е ясно.'] }] });
    expect(legalIndex(saved).filter((p) => !p.draft)).toEqual([{ path: '/obshti-usloviya/', draft: false }]);
  });

  it('are cached like other pages, since saving refreshes everything', () => {
    for (const id of legalIds) expect(cacheControlFor('GET', legalOriginals[id].path, { status: 200, setsCookie: false })).toBe(PAGE_CACHE);
  });
});

it('puts changed texts in the customer’s email', () => {
  const o = {
    reference: 'KT-00007', customerName: 'Иван', phone: '+359888123456', email: 'a@b.bg', city: 'Варна', deliveryMethod: 'office', deliveryDetails: 'Еконт',
    paymentMethod: 'cod', totalCents: 100, items: [], customerNote: '',
  } as unknown as Order;
  const mail = customerEmail(o, null, { ...bg.email, subject: 'Приехме {number}', call: 'Звъним на {phone}.', questions: '' });
  expect(mail.subject).toBe('Приехме KT-00007');
  expect(mail.text).toContain('Звъним на 0888 123 456.');
  expect(mail.text).not.toContain('Ако имате въпроси');
});

it('no page reads the original texts directly, which would ignore the changes', () => {
  const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.astro'));
  const direct = files.filter((f) => /import \{[^}]*\bbg\b[^}]*\} from/.test(readFileSync(join('src', f), 'utf8')));
  expect(direct).toEqual([]);
});
