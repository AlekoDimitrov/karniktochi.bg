// The storefront's view of the catalog. Everything reads D1 through src/lib/catalog.ts, and no page loads
// the whole catalog: listings are paginated, product pages read only what they show.
import { env } from 'cloudflare:workers';
import {
  cartLines,
  getProductPage,
  latestPublicProducts,
  listPublicPage,
  menuData,
  searchPublicPage,
  type ListingFilter,
  type Visibility,
} from './catalog';
import { mediaBase } from './media-base';

export type { Product } from './catalog';

/** Demo products show until the site is built with LAUNCH=1; after that they are left out everywhere. */
export const visibility: Visibility = { includeDemo: import.meta.env.LAUNCH !== '1' };

/** One page of /produkti/, a category, a group (src/lib/collections.ts) or a brand. */
export const getListingPage = (page: number, filter: ListingFilter = {}) => listPublicPage(env.DB, visibility, { ...filter, page });
export const getSearchPage = (query: string, page: number) => searchPublicPage(env.DB, visibility, query, page);
export const getMenu = () => menuData(env.DB, visibility);
export const getLatestProducts = (limit: number) => latestPublicProducts(env.DB, visibility, limit);
export const getProductPageData = (id: string) => getProductPage(env.DB, id, visibility);
export const getCartLines = (ids: string[]) => cartLines(env.DB, ids, visibility, mediaBase(env));
