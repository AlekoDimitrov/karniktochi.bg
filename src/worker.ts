// The Worker's entry: Astro answers requests, and the cron trigger (wrangler.jsonc) runs the supplier check
// (with an email to the shop when it fails) and sends again withdrawal confirmations that failed.
import { handle } from '@astrojs/cloudflare/handler';
import * as workers from 'cloudflare:workers';
import { productPurgeTags, purgerFrom, purgeTags, stockPurgeTags } from './lib/cache-purge';
import { checkSupplier, GAMA_ELIT, NOJOVETE } from './lib/supplier';
import { sendSupplierAlerts } from './lib/supplier-alerts';
import { retryAcknowledgements } from './lib/withdrawal';

/** The same text as in wrangler.jsonc (a test compares them). */
const NOJOVETE_CRON = '0 7,19 * * *';

export default {
  fetch: handle,
  async scheduled(controller, env) {
    // First, so a problem on the supplier's side can't stop it.
    await retryAcknowledgements().catch((e) => console.error('Retrying the withdrawal confirmations failed:', e));
    const supplier = controller.cron === NOJOVETE_CRON ? NOJOVETE : GAMA_ELIT;
    // A check that breaks half-way counts as one that couldn't read their site.
    const { changed, gaveUp } = await checkSupplier(env.DB, fetch, supplier).catch((e) => {
      console.error('Supplier check failed:', supplier.name, e);
      return { changed: [], gaveUp: true };
    });
    if (changed.length) await purgeTags(purgerFrom(workers), [...new Set(changed.flatMap((p) => [...productPurgeTags(p), ...stockPurgeTags(p.id)]))]);
    await sendSupplierAlerts(env, supplier, gaveUp);
  },
} satisfies ExportedHandler<Env>;
