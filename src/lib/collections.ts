// The groups of knives in the menu, besides the four categories: by type, by use, sets, new and best-selling.
// A product belongs to a group by its type ("Вид" in the admin), so nothing extra is filled in per product. Brands are
// not listed here: they come from the products themselves. No Astro imports, so tests can run it.
import type { Category } from './catalog';

export type Collection = {
  slug: string;
  title: string;
  /** In the menu, where the column already says what it is. */
  short?: string;
  types?: readonly string[];
  categories?: readonly Category[];
  /** Newest products only, this many. */
  newest?: number;
  /** Only products that have been ordered, most ordered first. */
  bestSelling?: boolean;
};

export const KNIFE_CATEGORIES = ['gotvarski', 'malki'] as const satisfies readonly Category[];
const SETS = ['Комплект ножове', 'Комплект ножове за стек'];
const CHEF = ['Готварски нож', 'Ориенталски готварски нож', 'Ориенталски нож', 'Китайски готварски нож'];
// Small knives (under 16 cm) are one or the other: Paring up to 10 cm, Petty / Utility (the same thing) above.
const SMALL = ['Paring', 'Petty / Utility'];
const JAPANESE_FISH = ['Деба', 'Янаги'];
const MEAT = ['Нож за месо', 'Нож за дране', 'Нож за транжиране', 'Нож за шунка и сьомга', 'Нож за месо и риба'];

export const SHOP_LINKS: readonly Collection[] = [
  { slug: 'kuhnenski-nozhove', title: 'Всички кухненски ножове', categories: KNIFE_CATEGORIES },
  { slug: 'novi', title: 'Нови предложения', newest: 48 },
  { slug: 'nay-prodavani', title: 'Най-продавани', bestSelling: true },
  { slug: 'komplekti-nozhove', title: 'Комплекти ножове', types: SETS },
];

export const BY_TYPE: readonly Collection[] = [
  { slug: 'nozhove-na-gotvacha', title: 'Ножове на готвача', short: 'Нож на готвача', types: CHEF },
  { slug: 'santoku', title: 'Santoku', types: ['Сантоку'] },
  { slug: 'nakiri', title: 'Nakiri', types: ['Накири'] },
  { slug: 'usuba', title: 'Usuba', types: ['Усуба'] },
  { slug: 'kiritsuke', title: 'Kiritsuke', types: ['Кирицуке'] },
  { slug: 'deba', title: 'Deba', types: ['Деба'] },
  { slug: 'yanagiba', title: 'Yanagiba', types: ['Янаги'] },
  { slug: 'petty-utility', title: 'Petty / Utility', types: ['Petty / Utility'] },
  { slug: 'paring', title: 'Paring', types: ['Paring'] },
  { slug: 'nozhove-za-filetirane-i-obezkostyavane', title: 'Ножове за филетиране и обезкостяване', short: 'Филетиране и обезкостяване', types: ['Нож за филетиране', 'Нож за обезкостяване'] },
  { slug: 'satari', title: 'Сатъри', short: 'Сатър', types: ['Сатър'] },
];

export const BY_USE: readonly Collection[] = [
  { slug: 'za-vsichko', title: 'Ножове за всичко', short: 'За всичко', types: [...CHEF, 'Сантоку', 'Кирицуке', ...SMALL] },
  { slug: 'za-zelenchutsi', title: 'Ножове за зеленчуци и плодове', short: 'За зеленчуци и плодове', types: ['Накири', 'Усуба', ...SMALL] },
  { slug: 'za-meso', title: 'Ножове за месо', short: 'За месо', types: [...MEAT, 'Нож за обезкостяване', 'Нож за филетиране', 'Сатър'] },
  { slug: 'za-riba', title: 'Ножове за риба и суши', short: 'За риба и суши', types: [...JAPANESE_FISH, 'Нож за филетиране', 'Нож за месо и риба', 'Нож за шунка и сьомга', 'Нож за стриди'] },
  { slug: 'za-hlyab', title: 'Ножове за хляб', short: 'За хляб', types: ['Нож за хляб'] },
  { slug: 'za-sirena', title: 'Ножове за сирена', short: 'За сирена', types: ['Нож за сирена'] },
  { slug: 'za-stek', title: 'Ножове за стек', short: 'За стек', types: ['Нож за стек', 'Комплект ножове за стек'] },
];

export const COLLECTIONS: readonly Collection[] = [...SHOP_LINKS, ...BY_TYPE, ...BY_USE];
export const collectionBySlug = (slug: string) => COLLECTIONS.find((c) => c.slug === slug);

/** Every type a menu group knows, for the suggestions in the admin's product form. */
export const KNOWN_TYPES = [...new Set(COLLECTIONS.flatMap((c) => c.types ?? []))].sort((a, b) => a.localeCompare(b, 'bg'));

/** Best-sellers appear in the menu once this many different products have been ordered. */
export const BEST_SELLERS_MIN = 4;
