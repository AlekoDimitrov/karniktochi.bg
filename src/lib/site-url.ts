/** The site's own address, without a trailing slash: staging names staging (astro.config.mjs). */
export const SITE_URL = (import.meta.env?.SITE ?? 'https://karniktochi.com').replace(/\/+$/, '');
