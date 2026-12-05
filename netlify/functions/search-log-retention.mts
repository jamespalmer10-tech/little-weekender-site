import { getStore } from '@netlify/blobs';
import type { Config } from '@netlify/functions';
import { SEARCH_LOG_STORE, deleteEventsOlderThan, utcDay, type SearchLogStore } from '../../src/lib/search-log.ts';

/**
 * 03:15 UTC daily. Scheduled functions run on published production deploys
 * only, so this prunes the live site-wide store and does not run on a preview.
 */
export default async function handler(): Promise<Response> {
  const store = getStore({ name: SEARCH_LOG_STORE, consistency: 'strong' }) as SearchLogStore;
  const deleted = await deleteEventsOlderThan(store, utcDay());
  console.log(`search-log retention deleted ${deleted} event blobs`);
  return new Response(null, { status: 200 });
}

export const config: Config = {
  schedule: '15 3 * * *',
};
