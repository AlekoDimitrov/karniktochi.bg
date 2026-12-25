declare namespace App {
  interface Locals {
    /** The site's texts for this request: src/i18n/bg.ts with the changes made in /admin/texts/. Set by src/middleware.ts. */
    bg: import('./lib/texts').SiteTexts;
    /** Only the changed texts, by key; the legal pages are built from these. */
    texts: import('./lib/texts').SavedTexts;
  }
}
