// The site's texts. The originals are in src/i18n/bg.ts and src/i18n/legal.ts; /admin/texts/ saves changes in the D1
// table `texts`, by key: 'home.workshopTitle', 'home.trust.0', 'legal.terms' (a whole page) and 'legal.terms.ready'.
// No Astro imports here, so tests can run it against a plain D1.
import { bg } from '../i18n/bg';
import { legalOriginals, type LegalId, type LegalPage, type LegalSection } from '../i18n/legal';
import { isEmail } from './checkout-input';

type Widen<T> = T extends string ? string : T extends readonly unknown[] ? readonly string[] : { readonly [K in keyof T]: Widen<T[K]> };
export type SiteTexts = Widen<typeof bg>;
export type SavedTexts = ReadonlyMap<string, string>;

const flatten = (value: unknown, prefix = ''): [string, string][] =>
  typeof value === 'string'
    ? [[prefix, value]]
    : Object.entries(value as object).flatMap(([k, v]) => flatten(v, prefix ? `${prefix}.${k}` : k));

/** Every text of bg.ts by key, as written in the file. */
export const ORIGINALS: ReadonlyMap<string, string> = new Map(flatten(bg));

/** The words the law asks for on the order button (чл. 49 ЗЗП) and to confirm a withdrawal (чл. 52а ЗЗП), and the withdrawal link, which the legal pages quote; not offered for editing. */
export const LOCKED = new Set(['checkout.submit', 'withdrawal.link', 'withdrawal.confirm']);

/** Texts that may be left empty; the page then shows nothing there. Buttons, titles and labels can't be. */
const MAY_BE_EMPTY = new Set([
  'shipping.freeOver', 'reviews.rating', ...bg.reviews.items.map((_, i) => `reviews.items.${i}`),
  'home.workshopEyebrow', 'home.workshopText', 'home.workshopCaption', 'home.workshopPostmarkYear', 'home.sharpeningText',
  'home.trust.0', 'home.trust.1', 'home.trust.2', 'hero.eyebrow', 'hero.tools', 'sharpening.sofiaHours', 'sharpening.varnaHours', 'sharpening.ivoHours', 'shop.eyebrow', 'shop.intro', 'product.payNote', 'product.care.all', 'product.care.dishwasher', 'product.care.wood', 'product.care.carbon', 'product.care.sharpening',
  'product.returns', 'footer.about', 'email.questions', 'company.returnsAddress',
]);

export async function readTexts(db: D1Database): Promise<Map<string, string>> {
  const rows = await db.prepare('SELECT key, value FROM texts').all<{ key: string; value: string }>();
  return new Map(rows.results.map((r) => [r.key, r.value]));
}

/** bg.ts with the saved changes put in. */
export function siteTexts(saved: SavedTexts): SiteTexts {
  const build = (value: unknown, prefix: string): unknown => {
    if (typeof value === 'string') return LOCKED.has(prefix) ? value : (saved.get(prefix) ?? value);
    const entries = Object.entries(value as object).map(([k, v]) => [k, build(v, prefix ? `${prefix}.${k}` : k)] as const);
    return Array.isArray(value) ? entries.map(([, v]) => v) : Object.fromEntries(entries);
  };
  return build(bg, '') as SiteTexts;
}

// ---- Legal pages as plain text -------------------------------------------------------------------------
// One line is one paragraph; a line starting with "# " is a heading, lines starting with "- " are a list.

export function legalToText(sections: LegalSection[]): string {
  return sections
    .map((s) => [...(s.heading ? [`# ${s.heading}`] : []), ...s.body.map((b) => (typeof b === 'string' ? b : b.map((i) => `- ${i}`).join('\n')))].join('\n\n'))
    .join('\n\n');
}

export function textToLegal(text: string): LegalSection[] {
  const out: LegalSection[] = [];
  let list: string[] | null = null;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const item = /^[-•]\s+(.+)$/.exec(line)?.[1];
    if (!item) list = null;
    if (!line) continue;
    const heading = /^#+\s*(.+)$/.exec(line)?.[1];
    if (heading) {
      out.push({ heading, body: [] });
      continue;
    }
    if (!out.length) out.push({ heading: '', body: [] });
    const { body } = out[out.length - 1];
    if (!item) body.push(line);
    else if (list) list.push(item);
    else body.push((list = [item]));
  }
  return out;
}

/** What the legal texts can use in {braces}: filled in from the company details and the footer's contacts. */
const legalValues = (t: SiteTexts): Record<string, string> => ({
  фирма: t.company.name,
  ЕИК: t.company.eik,
  адрес: t.company.address,
  'адрес за връщане': t.company.returnsAddress,
  имейл: t.footer.email,
  телефон: t.footer.phone,
  // For the owner to use again; the legal pages don't name it now. With free shipping off it shows a highlighted gap instead of a wrong promise.
  'безплатна доставка над': t.shipping.freeOver || '[сума]',
});
export const LEGAL_NAMES = Object.keys(legalValues(bg));

export const legalIds = Object.keys(legalOriginals) as LegalId[];
export const legalOriginalText = (id: LegalId) => legalToText(legalOriginals[id].sections);

/** Address and state of every legal page. A page is a draft until it is marked final in the admin (or in legal.ts). */
export const legalIndex = (saved: SavedTexts): Pick<LegalPage, 'path' | 'draft'>[] =>
  legalIds.map((id) => ({ path: legalOriginals[id].path, draft: isDraft(saved, id) }));

const isDraft = (saved: SavedTexts, id: LegalId) => {
  const ready = saved.get(`legal.${id}.ready`);
  return ready === undefined ? legalOriginals[id].draft : ready !== '1';
};

export function legalPage(saved: SavedTexts, id: LegalId): LegalPage {
  const values = legalValues(siteTexts(saved));
  const text = saved.get(`legal.${id}`) ?? legalOriginalText(id);
  return {
    ...legalOriginals[id],
    draft: isDraft(saved, id),
    sections: textToLegal(text.replace(/\{([^{}]+)\}/g, (all, name: string) => values[name] ?? all)),
  };
}

// ---- The admin's groups --------------------------------------------------------------------------------

export type TextGroup = { id: string; title: string; about: string; prefixes: string[]; legal?: LegalId };
export const TEXT_GROUPS: TextGroup[] = [
  { id: 'company', title: 'Company details', about: 'Name, ЕИК and addresses. The legal pages take them from here.', prefixes: ['company'] },
  { id: 'terms', title: 'Общи условия', about: 'Legal page', prefixes: [], legal: 'terms' },
  { id: 'delivery', title: 'Доставка и плащане', about: 'Legal page', prefixes: [], legal: 'delivery' },
  { id: 'returns', title: 'Право на отказ и връщане', about: 'Legal page', prefixes: [], legal: 'returns' },
  { id: 'privacy', title: 'Политика за поверителност', about: 'Legal page', prefixes: [], legal: 'privacy' },
  { id: 'home', title: 'Home page', about: 'The big banner, the workshop, sharpening', prefixes: ['hero', 'home'] },
  { id: 'sharpening', title: 'Sharpening page', about: 'Заточване: what you sharpen, how it works, the story, addresses', prefixes: ['sharpening'] },
  { id: 'quiz', title: 'Knife quiz', about: 'Questions, answers and results of the quiz beside the duck', prefixes: ['quiz'] },
  { id: 'site', title: 'Menu, footer and contacts', about: 'Reviews bar, free shipping, phone, email, address, menu, category names, what Google shows', prefixes: ['siteName', 'defaultTitle', 'defaultDescription', 'shipping', 'reviews', 'nav', 'categories', 'categoriesShort', 'footer'] },
  { id: 'shop', title: 'Shop and product pages', about: 'Texts around the products (the products themselves are under Products)', prefixes: ['shop', 'product'] },
  { id: 'cart', title: 'Cart and checkout', about: 'Cart, order form, messages, thank-you page', prefixes: ['cart', 'checkout', 'thanks', 'notFound'] },
  { id: 'withdrawal', title: 'Online withdrawal', about: 'The page where a customer withdraws from an order, and its email. The link and the confirm button are fixed', prefixes: ['withdrawal'] },
  { id: 'emails', title: 'Email to the customer', about: 'Sent after every order', prefixes: ['email'] },
];

export type TextField = { key: string; label: string; section: string; original: string; long: boolean };

const words = (key: string) => {
  const s = key.replace(/([a-z])([A-Z0-9])/g, '$1 $2').toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const LABELS: Record<string, string> = {
  'company.name': 'Company name', 'company.eik': 'ЕИК', 'company.address': 'Registered address (седалище)', 'company.returnsAddress': 'Address for returned goods',
  'footer.street': 'Shop address: street', 'footer.city': 'Shop address: city', 'footer.postalCode': 'Shop address: postal code',
  'reviews.title': 'Title', 'reviews.rating': 'Rating, always in view (empty = left out)', 'reviews.link': 'Link to Google',
  ...Object.fromEntries(bg.reviews.items.map((_, i) => [`reviews.items.${i}`, `Text ${i + 1} (empty = left out; all empty = no bar)`])),
  'shipping.freeOver': 'Free shipping for orders above (€). Changes the cart and new orders; write it in the legal pages yourself. Empty = no free shipping',
  'sharpening.sofiaHours': 'Opening hours, Sofia (empty = not shown)', 'sharpening.varnaHours': 'Opening hours, Rali Mavridov (empty = not shown)', 'sharpening.ivoHours': 'Opening hours, Maystor Ivo (empty = not shown)',
  'hero.tools': 'Moving emojis under the title (a space between them; empty = none)', 'product.care.all': 'Care: every knife', 'product.care.dishwasher': 'Care: dishwasher (not shown for wood and carbon steel)', 'product.care.wood': 'Care: knives with a wooden handle', 'product.care.carbon': 'Care: carbon steel knives', 'product.care.sharpening': 'Care: link to the sharpening page',
  defaultTitle: 'Title in Google', defaultDescription: 'Description in Google', siteName: 'Name of the shop',
  'hero.eyebrow': 'Small line above the title', 'home.workshopEyebrow': 'Workshop: small line above the title', 'shop.eyebrow': 'Small line above the title',
  'home.trust.0': 'Promise 1', 'home.trust.1': 'Promise 2', 'home.trust.2': 'Promise 3',
};
const SECTIONS: Record<string, string> = {
  hero: 'Banner', home: 'Rest of the page', shipping: 'Free shipping', reviews: 'Bar with what customers say', nav: 'Menu', categories: 'Category names', categoriesShort: 'Short category names (menu and chips)',
  footer: 'Footer and contacts', shop: 'Lists of products', product: 'Product page', cart: 'Cart', checkout: 'Order form', thanks: 'Thank-you page', notFound: 'Page not found',
};

/** The fields of a group, in the order of bg.ts. */
export function fieldsOf(group: TextGroup): TextField[] {
  return [...ORIGINALS]
    .filter(([key]) => group.prefixes.includes(key.split('.')[0]) && !LOCKED.has(key))
    .map(([key, original]) => {
      const [top, ...rest] = key.split('.');
      return { key, original, label: LABELS[key] ?? words(rest.join(' ') || top), section: SECTIONS[top] ?? '', long: original.length > 60 };
    });
}

/** Texts of a group still holding something in [square brackets]. */
export function unfilled(group: TextGroup, saved: SavedTexts): number {
  const all = group.legal
    ? [saved.get(`legal.${group.legal}`) ?? legalOriginalText(group.legal)]
    : fieldsOf(group).map((f) => saved.get(f.key) ?? f.original);
  return all.join('\n').match(/\[[^\]]+\]/g)?.length ?? 0;
}

// ---- Saving --------------------------------------------------------------------------------------------

const TEXT_MAX = 3000;
const LEGAL_MAX = 60000;
const names = (text: string) => [...text.matchAll(/\{([^{}]*)\}/g)].map((m) => m[1]);
const list = (values: string[]) => values.map((v) => `{${v}}`).join(', ');

/** What the group's saved texts are now; a form opened before a change carries another value. */
export async function textsVersion(group: TextGroup, saved: SavedTexts): Promise<string> {
  const keys = group.legal ? [`legal.${group.legal}`, `legal.${group.legal}.ready`] : fieldsOf(group).map((f) => f.key);
  const bytes = new TextEncoder().encode(JSON.stringify(keys.map((k) => saved.get(k) ?? null)));
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)).slice(0, 12), (b) => b.toString(16).padStart(2, '0')).join('');
}

export type TextsForm = { values: Map<string, string>; ready: boolean; version: string };
export type SaveTextsResult = { ok: true } | { ok: false; conflict: boolean; errors: Map<string, string> };

/** Reads the posted form: only this group's fields, line breaks as \n. */
export function parseTextsForm(group: TextGroup, form: FormData): TextsForm {
  const values = new Map<string, string>();
  const take = (key: string, long: boolean) => {
    const v = form.get(`t.${key}`);
    if (typeof v !== 'string') return;
    const text = v.replace(/\r\n?/g, '\n').trim();
    values.set(key, long ? text : text.replace(/\s+/g, ' '));
  };
  if (group.legal) take(`legal.${group.legal}`, true);
  else for (const f of fieldsOf(group)) take(f.key, f.long);
  return { values, ready: form.get('ready') === '1', version: String(form.get('version') ?? '') };
}

/** Saves a group. Nothing is saved if any text has an error or the group changed since the form was opened. */
export async function saveTexts(db: D1Database, group: TextGroup, form: TextsForm): Promise<SaveTextsResult> {
  const saved = await readTexts(db);
  const errors = new Map<string, string>();
  const originals = group.legal ? new Map([[`legal.${group.legal}`, legalOriginalText(group.legal)]]) : new Map(fieldsOf(group).map((f) => [f.key, f.original]));
  for (const [key, original] of originals) {
    const value = form.values.get(key);
    if (value === undefined) {
      errors.set(key, 'This field is missing. Reload the page.');
      continue;
    }
    const known = group.legal ? LEGAL_NAMES : [...new Set(names(original))];
    const unknown = names(value).filter((n) => !known.includes(n));
    const max = group.legal ? LEGAL_MAX : TEXT_MAX;
    if (!value && !MAY_BE_EMPTY.has(key)) errors.set(key, 'This text can’t be empty.');
    else if (value.length > max) errors.set(key, `Too long: ${value.length} characters, at most ${max}.`);
    else if (unknown.length) errors.set(key, `The site doesn’t know ${list(unknown)}. ${known.length ? `Here you can use ${list(known)}.` : 'Remove the { } brackets.'}`);
    else if (key === 'footer.email' && !isEmail(value)) errors.set(key, 'Enter a valid email address.');
    else if (key === 'shipping.freeOver' && value && !/^[1-9]\d{0,4}$/.test(value)) errors.set(key, 'Enter a whole number of euro, for example 120, or leave it empty.');
  }
  if (group.legal && form.ready && /\[[^\]]+\]/.test(form.values.get(`legal.${group.legal}`) ?? '')) {
    errors.set('ready', 'The page still has text in [square brackets]. Fill it in before marking the page as final.');
  }
  if (errors.size) return { ok: false, conflict: false, errors };
  if (form.version !== (await textsVersion(group, saved))) return { ok: false, conflict: true, errors };

  const next = new Map(form.values);
  if (group.legal) {
    originals.set(`legal.${group.legal}.ready`, legalOriginals[group.legal].draft ? '0' : '1');
    next.set(`legal.${group.legal}.ready`, form.ready ? '1' : '0');
  }
  const stmts: D1PreparedStatement[] = [];
  for (const [key, original] of originals) {
    const value = next.get(key)!;
    if (value === (saved.get(key) ?? original)) continue;
    // Back to the original: no row, so later changes to the original show too.
    if (value === original) stmts.push(db.prepare('DELETE FROM texts WHERE key = ?').bind(key));
    else {
      stmts.push(
        db
          .prepare(
            `INSERT INTO texts (key, value) VALUES (?, ?)
             ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
          )
          .bind(key, value),
      );
    }
  }
  if (stmts.length) await db.batch(stmts);
  return { ok: true };
}
