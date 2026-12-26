// The Worker's entry: Astro answers requests, and the cron trigger (wrangler.jsonc) runs the supplier check
// and sends again withdrawal confirmations that failed.
import { handle } from '@astrojs/cloudflare/handler';
import * as workers from 'cloudflare:workers';
import { productPurgeTags, purgerFrom, purgeTags, stockPurgeTags } from './lib/cache-purge';
import { checkSupplier, GAMA_ELIT, NOJOVETE } from './lib/supplier';
import { retryAcknowledgements } from './lib/withdrawal';

/** The same text as in wrangler.jsonc (a test compares them). */
const NOJOVETE_CRON = '0 0,6,12,18 * * *';

export default {
  fetch: handle,
  async scheduled(controller, env) {
    // First, so a problem on the supplier's side can't stop it.
    await retryAcknowledgements().catch((e) => console.error('Retrying the withdrawal confirmations failed:', e));
    const changed = await checkSupplier(env.DB, fetch, controller.cron === NOJOVETE_CRON ? NOJOVETE : GAMA_ELIT);
    if (changed.length) await purgeTags(purgerFrom(workers), [...new Set(changed.flatMap((p) => [...productPurgeTags(p), ...stockPurgeTags(p.id)]))]);
  },
} satisfies ExportedHandler<Env>;
