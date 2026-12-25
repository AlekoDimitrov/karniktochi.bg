// English names for the admin. The storefront's Bulgarian names stay in src/i18n/bg.ts.
import type { Category, ProductStatus } from './catalog';
import type { OrderStatus } from './orders';

export const categoryLabel: Record<Category, string> = {
  gotvarski: 'Chef’s knives',
  malki: 'Small and utility knives',
  kamani: 'Sharpening stones',
  poddrazhka: 'Care and accessories',
};

/** An order is accepted when it is placed; the call arranges delivery (DECISIONS 2026-11-26). Stored values unchanged. */
export const orderStatusLabel: Record<OrderStatus, string> = {
  new: 'To call',
  confirmed: 'Called',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  refused: 'Refused (COD)',
};

export const productStatusLabel: Record<ProductStatus, string> = {
  draft: 'Draft',
  published: 'Published',
  archived: 'Archived',
};
