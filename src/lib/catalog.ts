// Products and variants in Cloudflare D1. No Astro imports here, so tests can run it against a plain D1.
//
// Visibility: only published products with at least one active variant are public, and demo products
// only while `includeDemo` is on (it is off when the site is built with LAUNCH=1). Drafts, archived
// products and archived variants are never shown and can't be ordered.

import type { QuizRow } from './quiz';
import { BEST_SELLERS_MIN } from './collections';
import { searchIds, type SearchRow } from './search';
import { PHOTO_COLUMNS, photoSide, photoUrl, photosByProduct, toPhoto, type Photo, type PhotoRow } from './photos';

export const CATEGORIES = ['gotvarski', 'malki', 'kamani', 'poddrazhka'] as const;
export type Category = (typeof CATEGORIES)[number];
export const PRODUCT_STATUSES = ['draft', 'published', 'archived'] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];
export const VARIANT_STATUSES = ['active', 'archived'] as const;
export type VariantStatus = (typeof VARIANT_STATUSES)[number];

export type Variant = {
  id: string;
  productId: string;
  position: number;
  optionValue: string;
  optionKey: string;
  sku: string | null;
  priceCents: number;
  status: VariantStatus;
  stock: number;
};

export type Product = {
  id: string;
  name: string;
  brand: string;
  category: Category;
  type: string;
  steel: string;
  bladeLengthMm: number | null;
  handle: string;
  weightG: number | null;
  summary: string;
  description: string;
  series: string;
  status: ProductStatus;
  isDemo: boolean;
  optionName: string;
  optionLabel: string;
  nameEn: string | null;
  summaryEn: string | null;
  descriptionEn: string | null;
  createdAt: string;
  updatedAt: string;
  /** Ordered by position. Public reads include active variants only. */
  variants: Variant[];
  /**
   * Ordered by position; the first is the main photo. Listings and cards load the first two (the
   * second shows on hover), the product page all of them; reads that don't load photos leave it empty.
   */
  photos: Photo[];
};

export type Visibility = { includeDemo: boolean };

// ---- Slugs ----------------------------------------------------------------------------------------

// Official Bulgarian transliteration (Закон за транслитерацията, 2009): ъ → a, щ → sht, "ия" at the end
// of a word → "ia", and the law's one exception: България → Bulgaria.
const LATIN: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm',
  н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh',
  щ: 'sht', ъ: 'a', ь: 'y', ю: 'yu', я: 'ya',
};

export function transliterate(text: string): string {
  return text
    .toLowerCase()
    .replace(/българия/g, 'bulgaria')
    .replace(/ия(?![а-яё])/g, 'ia')
    .replace(/[а-яё]/g, (c) => LATIN[c] ?? '');
}

/** Lowercase Latin letters, digits and single dashes, from any Bulgarian or Latin text. */
export function slugify(text: string, max = 80): string {
  const s = transliterate(text.normalize('NFKD').replace(/[̀-ͯ]/g, ''))
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return s.slice(0, max).replace(/-+$/, '');
}

/** A slug for a new product that no product (in any status) uses yet: gyuto, gyuto-2, gyuto-3… */
export async function uniqueSlug(db: D1Database, name: string): Promise<string> {
  const base = slugify(name) || 'produkt';
  const rows = await db
    // Not LIKE: D1 refuses patterns over 50 bytes, and a slug can be longer.
    .prepare(`SELECT id FROM products WHERE id = ?1 OR substr(id, 1, length(?1) + 1) = ?1 || '-'`)
    .bind(base)
    .all<{ id: string }>();
  // "new" is the admin's /admin/products/new/ page, so no product may take it.
  const taken = new Set(['new', ...rows.results.map((r) => r.id)]);
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}

// ---- Reading --------------------------------------------------------------------------------------

export type ProductRow = {
  id: string;
  name: string;
  brand: string;
  category: Category;
  type: string;
  steel: string;
  blade_length_mm: number | null;
  handle: string;
  weight_g: number | null;
  summary: string;
  description: string;
  series: string;
  status: ProductStatus;
  is_demo: number;
  option_name: string;
  option_label: string;
  name_en: string | null;
  summary_en: string | null;
  description_en: string | null;
  created_at: string;
  updated_at: string;
};

export type VariantRow = {
  id: string;
  product_id: string;
  position: number;
  option_value: string;
  option_key: string;
  sku: string | null;
  price_cents: number;
  status: VariantStatus;
  stock: number;
};

const toVariant = (r: VariantRow): Variant => ({
  id: r.id,
  productId: r.product_id,
  position: r.position,
  optionValue: r.option_value,
  optionKey: r.option_key,
  sku: r.sku,
  priceCents: r.price_cents,
  status: r.status,
  stock: r.stock,
});

const toProduct = (r: ProductRow, variants: Variant[], photos: Photo[] = []): Product => ({
  id: r.id,
  name: r.name,
  brand: r.brand,
  category: r.category,
  type: r.type,
  steel: r.steel,
  bladeLengthMm: r.blade_length_mm,
  handle: r.handle,
  weightG: r.weight_g,
  summary: r.summary,
  description: r.description,
  series: r.series,
  status: r.status,
  isDemo: r.is_demo === 1,
  optionName: r.option_name,
  optionLabel: r.option_label,
  nameEn: r.name_en,
  summaryEn: r.summary_en,
  descriptionEn: r.description_en,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  variants,
  photos,
});

// Stock is the stock row's count; a variant without one has none.
export const VARIANT_COLUMNS = 'v.*, COALESCE(s.quantity, 0) AS stock';
const PUBLIC_PRODUCT = `p.status = 'published' AND (?1 = 1 OR p.is_demo = 0)`;

/** Published products with their active variants, newest first. */
export async function listPublicProducts(db: D1Database, vis: Visibility): Promise<Product[]> {
  const [products, variants] = await db.batch([
    db.prepare(`SELECT p.* FROM products p WHERE ${PUBLIC_PRODUCT} ORDER BY p.created_at DESC, p.id`).bind(vis.includeDemo ? 1 : 0),
    db
      .prepare(
        `SELECT ${VARIANT_COLUMNS} FROM variants v JOIN products p ON p.id = v.product_id
         LEFT JOIN stock s ON s.variant_id = v.id
         WHERE v.status = 'active' AND ${PUBLIC_PRODUCT} ORDER BY v.position, v.id`,
      )
      .bind(vis.includeDemo ? 1 : 0),
  ]);
  return assemble(products.results as ProductRow[], variants.results as VariantRow[]).filter((p) => p.variants.length > 0);
}

/** One published product with its active variants, or null if it isn't public. */
export async function getPublicProduct(db: D1Database, id: string, vis: Visibility): Promise<Product | null> {
  const [products, variants] = await db.batch([
    db.prepare(`SELECT p.* FROM products p WHERE p.id = ?2 AND ${PUBLIC_PRODUCT}`).bind(vis.includeDemo ? 1 : 0, id),
    db
      .prepare(
        `SELECT ${VARIANT_COLUMNS} FROM variants v LEFT JOIN stock s ON s.variant_id = v.id
         WHERE v.product_id = ? AND v.status = 'active' ORDER BY v.position, v.id`,
      )
      .bind(id),
  ]);
  const [product] = assemble(products.results as ProductRow[], variants.results as VariantRow[]);
  return product && product.variants.length > 0 ? product : null;
}

// A public product is listed only while it has at least one active variant.
const LISTED = `${PUBLIC_PRODUCT} AND EXISTS (SELECT 1 FROM variants av WHERE av.product_id = p.id AND av.status = 'active')`;
const NEWEST = 'ORDER BY p.created_at DESC, p.id';

/** Products per page on /produkti/ and the category pages. */
export const PAGE_SIZE = 24;
/** The brand to show beside a product's name: '' when the name already starts with it ("Global G-2 …"). */
export const brandLine = (brand: string, name: string) =>
  `${name} `.toLowerCase().startsWith(`${brand} `.toLowerCase()) ? '' : brand;

/**
 * Splits a delivery time such as "Доставка до 30 работни дни." out of a product's summary, so the product page can
 * show it in its own box above the buy button. `note` is '' when the summary has none.
 */
export function splitDeliveryNote(summary: string): { text: string; note: string } {
  const match = /(?:^|\s)(Доставка до \d+ работни дни)(?:\.|(?=\s|$))/i.exec(summary);
  if (!match) return { text: summary, note: '' };
  const text = `${summary.slice(0, match.index)} ${summary.slice(match.index + match[0].length)}`;
  return { text: text.replace(/ {2,}/g, ' ').trim(), note: match[1] };
}

/**
 * Splits lines such as "Твърдост: 63 HRC." out of a product's description, so the product page can show them as rows
 * of its table. A line counts when it has a short label (up to 3 words) before the colon; the rest stays text.
 */
export function splitSpecs(description: string): { text: string; rows: [string, string][] } {
  const rows = new Map<string, string>();
  const rest: string[] = [];
  for (const line of description.split('\n')) {
    const match = /^\s*(\p{L}[\p{L}-]*(?: \p{L}+){0,2}): +(\S.*?)\.?\s*$/u.exec(line);
    if (!match || match[1].length > 30 || match[1] === 'Внимание') {
      rest.push(line);
      continue;
    }
    const [, label, value] = match;
    const before = rows.get(label);
    rows.set(label, before ? `${before}, ${value}` : value.charAt(0).toUpperCase() + value.slice(1));
  }
  return { text: rest.join('\n').replace(/\n{3,}/g, '\n\n').trim(), rows: [...rows] };
}

/**
 * The rows of the table on a product page: the product's own fields with the description's rows put in. A row in the
 * description replaces the field with the same label. Everything about the blade is one row: its steel (unless the
 * description's "Острие" already names it), what the description says of it, and the hardness.
 */
export function specRows(fields: { type: [string, string]; edge: [string, string]; rest: [string, string][] }, described: [string, string][]): [string, string][] {
  const extra = new Map(described);
  const [edgeLabel, steelField] = fields.edge;
  const hrc = /,?\s*([\d–-]+ HRC)/;
  const steel = (extra.get('Стомана') ?? steelField).replace(hrc, '').trim();
  const about = extra.get('Острие') ?? '';
  const [name] = steel.split(/[\s,]/, 1);
  const parts = [
    name && !about.toLowerCase().includes(name.toLowerCase()) ? steelText(steel) : '',
    about,
    extra.get('Твърдост') ?? hrc.exec(steelField)?.[1] ?? '',
  ].filter(Boolean);
  const edge = parts.map((p, i) => (i ? p.charAt(0).toLowerCase() + p.slice(1) : p)).join(', ');
  const rows: [string, string][] = [fields.type, [edgeLabel, edge], ...fields.rest];
  const known = new Set([...rows.map(([label]) => label), 'Стомана', 'Твърдост', 'Острие']);
  return [
    ...rows.map(([label, value]): [string, string] => [label, label === edgeLabel ? value : (extra.get(label) ?? value)]),
    ...described.filter(([label]) => !known.has(label)),
  ].filter(([, value]) => value);
}

/** "VG10" → "Стомана VG10", "Неръждаема, с покритие" → "Неръждаема стомана, с покритие". */
const steelText = (steel: string) => {
  if (/стомана/i.test(steel)) return steel;
  const text = /^[а-я]/i.test(steel) ? steel.replace(/^[^\s,]+/, '$& стомана') : `Стомана ${steel}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/** Related products on a product page (same category, other series). */
export const RELATED_LIMIT = 4;
/** Other models on a product page (same series). Series are small; this only caps a mistake. */
export const OTHER_MODELS_LIMIT = 24;

// Statements for the products whose ids `ids` selects (a subquery using ?1 and its own parameters), with their
// active variants and photos: the first two for cards (the second is shown on hover), or all of them. All three are bound to
// `args`, so they can go in one batch with other statements.
function productsAndVariants(db: D1Database, ids: string, args: unknown[], photos: 'card' | 'all' = 'card') {
  return [
    db.prepare(`SELECT p.* FROM products p WHERE p.id IN (${ids}) ${NEWEST}`).bind(...args),
    db
      .prepare(
        `SELECT ${VARIANT_COLUMNS} FROM variants v LEFT JOIN stock s ON s.variant_id = v.id
         WHERE v.status = 'active' AND v.product_id IN (${ids}) ORDER BY v.position, v.id`,
      )
      .bind(...args),
    db
      .prepare(
        `SELECT ${PHOTO_COLUMNS} FROM product_photos ph WHERE ph.product_id IN (${ids})
         ${photos === 'card' ? 'AND ph.position < 2' : ''} ORDER BY ph.position, ph.id`,
      )
      .bind(...args),
  ];
}

export type ListingPage = { products: Product[]; total: number; page: number; pages: number };

/** One page of listed products, newest first unless `filter` says otherwise. Pages start at 1. */
export async function listPublicPage(
  db: D1Database,
  vis: Visibility,
  { page, perPage = PAGE_SIZE, ...filter }: ListingFilter & { page: number; perPage?: number },
): Promise<ListingPage> {
  const where = `${LISTED} AND (?2 IS NULL OR p.category IN (SELECT value FROM json_each(?2)))
    AND (?3 IS NULL OR p.type IN (SELECT value FROM json_each(?3))) AND (?4 IS NULL OR p.brand IN (SELECT value FROM json_each(?4)))`;
  const from = filter.bestSelling ? `products p JOIN ${SOLD} b ON b.id = p.id` : 'products p';
  const order = filter.bestSelling ? 'ORDER BY b.sold DESC, p.created_at DESC, p.id' : NEWEST;
  const list = (values?: readonly string[]) => (values ? JSON.stringify(values) : null);
  const max = filter.newest ?? Number.MAX_SAFE_INTEGER;
  const offset = (page - 1) * perPage;
  const which = [vis.includeDemo ? 1 : 0, list(filter.category ? [filter.category] : filter.categories), list(filter.types), list(filter.brands)];
  const args = [...which, Math.max(0, Math.min(perPage, max - offset)), offset];
  const ids = `SELECT p.id FROM ${from} WHERE ${where} ${order} LIMIT ?5 OFFSET ?6`;
  const [count, products, variants, photos, sold] = await db.batch([
    db.prepare(`SELECT COUNT(*) AS n FROM ${from} WHERE ${where}`).bind(...which),
    ...productsAndVariants(db, ids, args),
    // The products come newest first; for best-sellers their real order is needed too.
    ...(filter.bestSelling ? [db.prepare(ids).bind(...args)] : []),
  ]);
  const total = Math.min((count.results[0] as { n: number }).n, max);
  const found = assemble(products.results as ProductRow[], variants.results as VariantRow[], photos.results as PhotoRow[]);
  return {
    products: sold ? inOrder(found, (sold.results as { id: string }[]).map((r) => r.id)) : found,
    total,
    page,
    pages: Math.max(1, Math.ceil(total / perPage)),
  };
}

const inOrder = (products: Product[], ids: string[]) => {
  const at = new Map(ids.map((id, i) => [id, i]));
  return products.sort((a, b) => at.get(a.id)! - at.get(b.id)!);
};

/** Which products a listing shows; every field given must match. */
export type ListingFilter = {
  category?: Category;
  categories?: readonly Category[];
  types?: readonly string[];
  brands?: readonly string[];
  /** Only this many of the newest. */
  newest?: number;
  /** Only ordered products, most ordered first (cancelled and refused orders don't count). */
  bestSelling?: boolean;
};

const SOLD = `(SELECT oi.product_id AS id, SUM(oi.quantity) AS sold FROM order_items oi JOIN orders o ON o.id = oi.order_id
  WHERE o.status NOT IN ('cancelled', 'refused') GROUP BY oi.product_id)`;

/** Listed products by id, in the order of `ids`. */
export async function productsByIds(db: D1Database, vis: Visibility, ids: string[]): Promise<Product[]> {
  if (!ids.length) return [];
  const select = `SELECT p.id FROM products p WHERE ${LISTED} AND p.id IN (SELECT value FROM json_each(?2))`;
  const [products, variants, photos] = await db.batch(productsAndVariants(db, select, [vis.includeDemo ? 1 : 0, JSON.stringify(ids)]));
  return inOrder(assemble(products.results as ProductRow[], variants.results as VariantRow[], photos.results as PhotoRow[]), ids);
}

/** One page of the products that match a search (src/lib/search.ts). */
export async function searchPublicPage(db: D1Database, vis: Visibility, query: string, page: number, perPage = PAGE_SIZE): Promise<ListingPage> {
  const rows = await db
    .prepare(
      `SELECT p.id, p.name, p.brand, p.type, p.series, p.category,
         (SELECT GROUP_CONCAT(v.sku, ' ') FROM variants v WHERE v.product_id = p.id AND v.status = 'active') AS skus
       FROM products p WHERE ${LISTED} ${NEWEST}`,
    )
    .bind(vis.includeDemo ? 1 : 0)
    .all<SearchRow>();
  const ids = searchIds(rows.results, query);
  const products = await productsByIds(db, vis, ids.slice((page - 1) * perPage, page * perPage));
  return { products, total: ids.length, page, pages: Math.max(1, Math.ceil(ids.length / perPage)) };
}

/** What the quiz (src/lib/quiz.ts) chooses from: listed products of these types, with their stock and lowest price. */
export async function quizRows(db: D1Database, vis: Visibility, types: readonly string[]): Promise<QuizRow[]> {
  const { results } = await db
    .prepare(
      `SELECT p.id, p.blade_length_mm AS length, p.summary, MIN(v.price_cents) AS price, SUM(COALESCE(s.quantity, 0)) AS stock
       FROM products p JOIN variants v ON v.product_id = p.id AND v.status = 'active' LEFT JOIN stock s ON s.variant_id = v.id
       WHERE ${LISTED} AND p.type IN (SELECT value FROM json_each(?2)) GROUP BY p.id ORDER BY price, p.id`,
    )
    .bind(vis.includeDemo ? 1 : 0, JSON.stringify(types))
    .all<QuizRow>();
  return results;
}

export type MenuData = { brands: { slug: string; name: string; spellings: string[] }[]; types: Set<string>; sold: number };

/** What the menu needs: the brands and types that have listed products, and how many different products were ordered (counted up to BEST_SELLERS_MIN). */
export async function menuData(db: D1Database, vis: Visibility): Promise<MenuData> {
  const [kinds, sold] = await db.batch<{ brand: string; type: string; n: number }>([
    db.prepare(`SELECT DISTINCT p.brand, p.type FROM products p WHERE ${LISTED} ORDER BY p.brand`).bind(vis.includeDemo ? 1 : 0),
    // Stops at the limit, so it stays quick with thousands of orders.
    db.prepare(
      `SELECT COUNT(*) AS n FROM (SELECT DISTINCT p.id FROM order_items oi JOIN orders o ON o.id = oi.order_id JOIN products p ON p.id = oi.product_id
       WHERE ${LISTED} AND o.status NOT IN ('cancelled', 'refused') LIMIT ${BEST_SELLERS_MIN})`,
    ).bind(vis.includeDemo ? 1 : 0),
  ]);
  const brands = new Map<string, MenuData['brands'][number]>();
  for (const { brand } of kinds.results) {
    const slug = slugify(brand);
    if (!slug) continue;
    const known = brands.get(slug);
    if (!known) brands.set(slug, { slug, name: brand, spellings: [brand] });
    else if (!known.spellings.includes(brand)) known.spellings.push(brand);
  }
  return { brands: [...brands.values()], types: new Set(kinds.results.map((r) => r.type)), sold: sold.results[0].n };
}

/** The newest `limit` listed products (the home page). */
export async function latestPublicProducts(db: D1Database, vis: Visibility, limit: number): Promise<Product[]> {
  const ids = `SELECT p.id FROM products p WHERE ${LISTED} ${NEWEST} LIMIT ?2`;
  const [products, variants, photos] = await db.batch(productsAndVariants(db, ids, [vis.includeDemo ? 1 : 0, limit]));
  return assemble(products.results as ProductRow[], variants.results as VariantRow[], photos.results as PhotoRow[]);
}

export type ProductPageData = { product: Product; otherModels: Product[]; related: Product[] };

/**
 * Everything a product page shows: the product with its active variants, the other models in its series,
 * and up to RELATED_LIMIT related products from its category (outside its series). Null if it isn't public.
 * With `anyStatus` (the admin preview) the product itself may be a draft, archived or without active
 * variants; the other models and related products are still public ones only.
 */
export async function getProductPage(
  db: D1Database,
  id: string,
  vis: Visibility,
  { anyStatus = false }: { anyStatus?: boolean } = {},
): Promise<ProductPageData | null> {
  const series = '(SELECT series FROM products WHERE id = ?2)';
  const category = '(SELECT category FROM products WHERE id = ?2)';
  const others = `SELECT p.id FROM products p WHERE ${LISTED} AND p.id <> ?2 AND p.series <> '' AND p.series = ${series}
    ${NEWEST} LIMIT ${OTHER_MODELS_LIMIT}`;
  const related = `SELECT p.id FROM products p WHERE ${LISTED} AND p.id <> ?2 AND p.category = ${category}
    AND (p.series = '' OR p.series <> ${series}) ${NEWEST} LIMIT ${RELATED_LIMIT}`;
  const args = [vis.includeDemo ? 1 : 0, id];
  const [self, selfVariants, selfPhotos, otherRows, otherVariants, otherPhotos, relatedRows, relatedVariants, relatedPhotos] =
    await db.batch([
      ...productsAndVariants(db, `SELECT p.id FROM products p WHERE p.id = ?2${anyStatus ? '' : ` AND ${LISTED}`}`, args, 'all'),
      ...productsAndVariants(db, others, args),
      ...productsAndVariants(db, related, args),
    ]);
  const [product] = assemble(self.results as ProductRow[], selfVariants.results as VariantRow[], selfPhotos.results as PhotoRow[]);
  if (!product) return null;
  return {
    product,
    otherModels: assemble(otherRows.results as ProductRow[], otherVariants.results as VariantRow[], otherPhotos.results as PhotoRow[]),
    related: assemble(relatedRows.results as ProductRow[], relatedVariants.results as VariantRow[], relatedPhotos.results as PhotoRow[]),
  };
}

/** ?page= value to a page number: absent is 1; anything but a plain positive integer is null (a 404). */
export function parsePage(value: string | null): number | null {
  if (value === null) return 1;
  return /^[1-9]\d{0,4}$/.test(value) ? Number(value) : null;
}

/** What the cart and checkout show for a variant. */
export type CartLineInfo = {
  id: string;
  productId: string;
  name: string;
  brand: string;
  /** e.g. "Дължина: 210 мм"; empty for products without choices. */
  option: string;
  url: string;
  priceCents: number;
  stock: number;
  /** URL of the main photo's smallest rendition (at most 400 px), or null without photos. */
  photo: string | null;
};

/** Most variant ids one /api/cart-lines request may ask for. */
export const CART_LINES_MAX = 50;

/** Comma-separated variant ids from ?ids=, de-duplicated; null if missing, malformed or more than CART_LINES_MAX. */
export function parseCartIds(value: string | null): string[] | null {
  if (!value) return null;
  const ids = [...new Set(value.split(','))];
  if (ids.length > CART_LINES_MAX || ids.some((id) => !/^[a-z0-9_-]{1,64}$/.test(id))) return null;
  return ids;
}

/**
 * Cart line details for the public, active variants among `ids` (others are left out). Photo URLs start with
 * `mediaBase` (src/lib/media-base.ts).
 */
export async function cartLines(db: D1Database, ids: string[], vis: Visibility, mediaBase: string): Promise<Record<string, CartLineInfo>> {
  if (!ids.length) return {};
  const rows = await db
    .prepare(
      `SELECT v.id, v.product_id, v.option_value, v.option_key, v.price_cents, COALESCE(s.quantity, 0) AS stock,
         p.name, p.brand, p.option_label,
         (SELECT COUNT(*) FROM variants x WHERE x.product_id = p.id AND x.status = 'active') AS choices,
         ph.key AS photo_key, ph.format AS photo_format, ph.sizes AS photo_sizes, ph.width AS photo_width,
         ph.height AS photo_height
       FROM variants v JOIN products p ON p.id = v.product_id LEFT JOIN stock s ON s.variant_id = v.id
       LEFT JOIN product_photos ph ON ph.id = (SELECT id FROM product_photos WHERE product_id = p.id ORDER BY position, id LIMIT 1)
       WHERE v.id IN (${ids.map((_, i) => `?${i + 2}`).join(',')}) AND v.status = 'active' AND ${PUBLIC_PRODUCT}`,
    )
    .bind(vis.includeDemo ? 1 : 0, ...ids)
    .all<{
      id: string; product_id: string; option_value: string; option_key: string; price_cents: number; stock: number;
      name: string; brand: string; option_label: string; choices: number;
      // The main photo; all null without photos.
      photo_key: string | null; photo_format: Photo['format']; photo_sizes: string; photo_width: number; photo_height: number;
    }>();
  return Object.fromEntries(
    rows.results.map((r) => [
      r.id,
      {
        id: r.id,
        productId: r.product_id,
        name: r.name,
        brand: brandLine(r.brand, r.name),
        option: r.choices > 1 ? optionText(r.option_label, r.option_value) : '',
        url: `/produkti/${r.product_id}/${r.choices > 1 ? `?v=${encodeURIComponent(r.option_key)}` : ''}`,
        priceCents: r.price_cents,
        stock: r.stock,
        photo: r.photo_key ? mainPhotoUrl(mediaBase, r.photo_key, r.photo_format, r.photo_sizes, r.photo_width, r.photo_height) : null,
      },
    ]),
  );
}

// The URL of a main photo's rendition of at most 400 px, from its columns.
function mainPhotoUrl(base: string, key: string, format: Photo['format'], sizes: string, width: number, height: number) {
  const photo = toPhoto({ id: '', product_id: '', position: 0, key, format, sizes, alt: '', width, height });
  return photoUrl(base, photo, photoSide(photo, 400));
}

/** Every product in any status with all its variants, for the admin. Newest first. */
export async function listAllProducts(db: D1Database): Promise<Product[]> {
  const [products, variants] = await db.batch([
    db.prepare('SELECT p.* FROM products p ORDER BY p.created_at DESC, p.id'),
    db.prepare(`SELECT ${VARIANT_COLUMNS} FROM variants v LEFT JOIN stock s ON s.variant_id = v.id ORDER BY v.position, v.id`),
  ]);
  return assemble(products.results as ProductRow[], variants.results as VariantRow[]);
}

export function assemble(products: ProductRow[], variants: VariantRow[], photos: PhotoRow[] = []): Product[] {
  const byProduct = new Map<string, Variant[]>();
  for (const v of variants) {
    const list = byProduct.get(v.product_id) ?? [];
    list.push(toVariant(v));
    byProduct.set(v.product_id, list);
  }
  const photosOf = photosByProduct(photos);
  return products.map((p) => toProduct(p, byProduct.get(p.id) ?? [], photosOf.get(p.id) ?? []));
}

/** Live stock for every public variant, as { [variantId]: count }. */
export async function publicStock(db: D1Database, vis: Visibility): Promise<Record<string, number>> {
  const rows = await db
    .prepare(
      `SELECT v.id, COALESCE(s.quantity, 0) AS stock FROM variants v JOIN products p ON p.id = v.product_id
       LEFT JOIN stock s ON s.variant_id = v.id WHERE v.status = 'active' AND ${PUBLIC_PRODUCT}`,
    )
    .bind(vis.includeDemo ? 1 : 0)
    .all<{ id: string; stock: number }>();
  return Object.fromEntries(rows.results.map((r) => [r.id, r.stock]));
}

/** A variant that can be ordered right now, with what the order needs to snapshot. */
export type OrderableVariant = {
  variantId: string;
  productId: string;
  /** Brand and name, as shown in orders and emails. */
  name: string;
  /** e.g. "Дължина: 210 мм"; empty for products without choices. */
  optionLabel: string;
  priceCents: number;
};

/** The variants among `ids` that are public and active (others are left out). */
export async function orderableVariants(db: D1Database, ids: string[], vis: Visibility): Promise<Map<string, OrderableVariant>> {
  if (!ids.length) return new Map();
  const rows = await db
    .prepare(
      `SELECT v.id, v.product_id, v.option_value, v.price_cents, p.name, p.brand, p.option_label
       FROM variants v JOIN products p ON p.id = v.product_id
       WHERE v.id IN (${ids.map((_, i) => `?${i + 2}`).join(',')}) AND v.status = 'active' AND ${PUBLIC_PRODUCT}`,
    )
    .bind(vis.includeDemo ? 1 : 0, ...ids)
    .all<{ id: string; product_id: string; option_value: string; price_cents: number; name: string; brand: string; option_label: string }>();
  return new Map(
    rows.results.map((r) => [
      r.id,
      {
        variantId: r.id,
        productId: r.product_id,
        name: [brandLine(r.brand, r.name), r.name].filter(Boolean).join(' '),
        optionLabel: optionText(r.option_label, r.option_value),
        priceCents: r.price_cents,
      },
    ]),
  );
}

/** "Дължина: 210 мм", or just the value if there is no label, or '' for the default variant. */
export const optionText = (label: string, value: string) => (value ? (label ? `${label}: ${value}` : value) : '');

// ---- Helpers for pages ----------------------------------------------------------------------------

export const priceRange = (p: Product) => {
  const prices = p.variants.map((v) => v.priceCents);
  return { min: Math.min(...prices), max: Math.max(...prices) };
};
export const totalStock = (p: Product) => p.variants.reduce((n, v) => n + Math.max(0, v.stock), 0);
export const hasChoices = (p: Product) => p.variants.length > 1;

// ---- Writing --------------------------------------------------------------------------------------

export type VariantInput = {
  optionValue: string;
  sku: string | null;
  priceCents: number;
  stock: number;
  status?: VariantStatus;
};

export type ProductInput = {
  name: string;
  brand: string;
  category: Category;
  type: string;
  steel: string;
  bladeLengthMm: number | null;
  handle: string;
  weightG: number | null;
  summary: string;
  description: string;
  series: string;
  status: ProductStatus;
  isDemo?: boolean;
  optionName: string;
  optionLabel: string;
  nameEn?: string | null;
  summaryEn?: string | null;
  descriptionEn?: string | null;
  variants: VariantInput[];
};

const randomId = (bytes = 6) =>
  Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, '0')).join('');

export const newVariantId = () => `v_${randomId()}`;

/** URL keys for option values, unique within the product: 210-mm, 240-mm, … */
export function optionKeys(values: string[]): string[] {
  const used = new Set<string>();
  return values.map((value, i) => {
    const base = slugify(value, 40) || String(i + 1);
    let key = base;
    for (let n = 2; used.has(key); n++) key = `${base}-${n}`;
    used.add(key);
    return key;
  });
}

/** Creates a product with its variants and their stock in one batch. Returns the new slug. */
export async function createProduct(db: D1Database, input: ProductInput): Promise<string> {
  const id = await uniqueSlug(db, input.name);
  const keys = optionKeys(input.variants.map((v) => v.optionValue));
  const stmts = [
    db
      .prepare(
        `INSERT INTO products (id, name, brand, category, type, steel, blade_length_mm, handle, weight_g, summary,
           description, series, status, is_demo, option_name, option_label, name_en, summary_en, description_en)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id, input.name, input.brand, input.category, input.type, input.steel, input.bladeLengthMm, input.handle,
        input.weightG, input.summary, input.description, input.series, input.status, input.isDemo ? 1 : 0,
        input.optionName, input.optionLabel, input.nameEn ?? null, input.summaryEn ?? null, input.descriptionEn ?? null,
      ),
  ];
  input.variants.forEach((v, i) => {
    const vid = newVariantId();
    stmts.push(
      db
        .prepare(
          `INSERT INTO variants (id, product_id, position, option_value, option_key, sku, price_cents, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(vid, id, i, v.optionValue, keys[i], v.sku, v.priceCents, v.status ?? 'active'),
      db.prepare('INSERT INTO stock (variant_id, quantity) VALUES (?, ?)').bind(vid, v.stock),
    );
  });
  await db.batch(stmts);
  return id;
}

export async function setProductStatus(db: D1Database, id: string, status: ProductStatus) {
  await db
    .prepare(`UPDATE products SET status = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?`)
    .bind(status, id)
    .run();
}

/** The product a variant (in any status) belongs to, or null if there is no such variant. */
export async function variantProductId(db: D1Database, id: string): Promise<string | null> {
  return (await db.prepare('SELECT product_id FROM variants WHERE id = ?').bind(id).first<string>('product_id')) ?? null;
}

export async function setVariantStatus(db: D1Database, id: string, status: VariantStatus) {
  await db.prepare('UPDATE variants SET status = ? WHERE id = ?').bind(status, id).run();
}
