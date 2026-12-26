// The Worker's entry: Astro answers requests, and the cron trigger (wrangler.jsonc) runs the supplier check
// and sends again withdrawal confirmations that failed.
import { handle } from '@astrojs/cloudflare/handler';
import * as workers from 'cloudflare:workers';
import { productPurgeTags, purgerFrom, purgeTags, stockPurgeTags } from './lib/cache-purge';
import { checkSupplier } from './lib/supplier';
import { retryAcknowledgements } from './lib/withdrawal';

export default {
  fetch: handle,
  async scheduled(_controller, env) {
    // First, so a problem on the supplier's side can't stop it.
    await retryAcknowledgements().catch((e) => console.error('Retrying the withdrawal confirmations failed:', e));
    const changed = await checkSupplier(env.DB);
    if (changed.length) await purgeTags(purgerFrom(workers), [...new Set(changed.flatMap((p) => [...productPurgeTags(p), ...stockPurgeTags(p.id)]))]);
  },
} satisfies ExportedHandler<Env>;
