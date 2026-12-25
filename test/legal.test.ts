import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bg } from '../src/i18n/bg';
import { DRAFT_BANNER, delivery, legalOriginals, returns, terms, type LegalPage } from '../src/i18n/legal';
import { canonicalUrl, sitemapLegal } from '../src/lib/seo';
import { legalPage } from '../src/lib/texts';

const text = (p: LegalPage) => p.sections.flatMap((s) => [s.heading, ...s.body.flat()]).join('\n');
const legalPages = Object.values(legalOriginals);
const site = new URL('https://karniktochi.com');

describe('legal pages', () => {
  it('each have a route and are linked from the footer', () => {
    const footer = readFileSync('src/components/Footer.astro', 'utf8');
    expect(legalPages).toHaveLength(4);
    for (const p of legalPages) expect(existsSync(`src/pages${p.path.slice(0, -1)}.astro`), p.path).toBe(true);
    for (const name of ['delivery', 'returns', 'terms', 'privacy']) expect(footer).toContain(`{${name}.path}`);
    expect(footer).not.toContain('href="#"');
  });

  it('stay out of the sitemap and have no canonical address while they are drafts', () => {
    const [draft, final] = [{ ...terms, draft: true }, { ...delivery, draft: false }];
    expect(sitemapLegal([draft, final])).toEqual([{ path: '/dostavka/' }]);
    expect(canonicalUrl(site, new URL(draft.path, site), [draft, final])).toBeNull();
    expect(canonicalUrl(site, new URL(final.path, site), [draft, final])).toBe('https://karniktochi.com/dostavka/');
    expect(DRAFT_BANNER).toBe('ЧЕРНОВА – не е правно проверена');
  });

  it('agree with how the shop works: accepted when placed, 14 days, the courier is paid by the customer', () => {
    expect(text(terms)).toContain('Поръчката е приета с нейното изпращане');
    expect(text(terms)).toContain(bg.checkout.submit);
    expect(text(returns)).toContain('14 дни');
    expect(text(delivery)).toContain('Плащате я директно на куриера');
    for (const p of legalPages) expect(text(p)).not.toMatch(/потвърди(м|ме) поръчката/);
  });

  it('name the company, without a VAT number, and leave out what the owner removed', () => {
    const shown = legalPage(new Map(), 'terms').sections.flatMap((s) => s.body.flat()).join('\n');
    expect(shown).toContain('Търговец: МАЙСТОРЛЪК ЕООД (MAISTORLUK LTD)\nЕИК: BG204951634\nСедалище и адрес на управление: ул. Рали Мавридов, 35, гр. Варна');
    expect(shown).not.toMatch(/ДДС номер|само на територията на България|Продаваме ножове/);
  });
});
