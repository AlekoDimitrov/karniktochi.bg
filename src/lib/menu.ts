// Which groups the menu and the sitemap show: only those with something in them.
import type { MenuData } from './catalog';
import { BEST_SELLERS_MIN, type Collection } from './collections';

export const visibleLinks = (links: readonly Collection[], menu: Pick<MenuData, 'types' | 'sold'>) =>
  links.filter((c) => (c.bestSelling ? menu.sold >= BEST_SELLERS_MIN : !c.types || c.types.some((t) => menu.types.has(t))));
