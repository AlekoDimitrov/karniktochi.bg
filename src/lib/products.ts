// The storefront's view of the catalog. Everything reads D1 through src/lib/catalog.ts, and no page loads
// the whole catalog: listings are paginated, product pages read only what they show.
import { env } from 'cloudflare:workers';
import {
  cartLines,
  getProductPage,
  latestPublicProducts,
  listPublicPage,
  menuData,
  productsByIds,
  quizRows,
  searchPublicPage,
  type ListingFilter,
  type MenuData,
  type Visibility,
} from './catalog';
import { mediaBase } from './media-base';
import { JOBS, pickKnives, type Answers } from './quiz';

export type { Product } from './catalog';

/** Demo products show until the site is built with LAUNCH=1; after that they are left out everywhere. */
export const visibility: Visibility = { includeDemo: import.meta.env.LAUNCH !== '1' };

/** One page of /produkti/, a category, a group (src/lib/collections.ts) or a brand. */
export const getListingPage = (page: number, filter: ListingFilter = {}) => listPublicPage(env.DB, visibility, { ...filter, page });
export const getSearchPage = (query: string, page: number) => searchPublicPage(env.DB, visibility, query, page);

// Every page has the menu, and it changes only when a brand or type comes or goes: kept for a minute per Worker
// instance (pages themselves are cached as long). `fresh` reads it again, for a brand it doesn't know yet.
const MENU_MS = 60_000;
let menu: { data: MenuData; at: number } | undefined;
export async function getMenu({ fresh = false } = {}): Promise<MenuData> {
  if (fresh || !menu || Date.now() - menu.at > MENU_MS) menu = { data: await menuData(env.DB, visibility), at: Date.now() };
  return menu.data;
}
export const getLatestProducts = (limit: number) => latestPublicProducts(env.DB, visibility, limit);
/** The quiz's suggestions, cheapest first. `exact` is false when no knife fits every answer. */
export async function getQuizResult(answers: Answers) {
  const { ids, exact } = pickKnives(await quizRows(env.DB, visibility, JOBS[answers.za].types), answers);
  return { products: await productsByIds(env.DB, visibility, ids), exact };
}
export const getProductPageData = (id: string) => getProductPage(env.DB, id, visibility);
export const getCartLines = (ids: string[]) => cartLines(env.DB, ids, visibility, mediaBase(env));
