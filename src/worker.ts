// The Worker's entry: Astro answers requests, and the cron trigger (wrangler.jsonc) runs the supplier check.
import { handle } from '@astrojs/cloudflare/handler';
import * as workers from 'cloudflare:workers';
import { productPurgeTags, purgerFrom, purgeTags, stockPurgeTags } from './lib/cache-purge';
import { checkSupplier } from './lib/supplier';

export default {
  fetch: handle,
  async scheduled(_controller, env) {
    const changed = await checkSupplier(env.DB);
    if (changed.length) await purgeTags(purgerFrom(workers), [...new Set(changed.flatMap((p) => [...productPurgeTags(p), ...stockPurgeTags(p.id)]))]);
  },
} satisfies ExportedHandler<Env>;
