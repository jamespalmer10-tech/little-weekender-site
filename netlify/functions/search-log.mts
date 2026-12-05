import { randomBytes } from 'node:crypto';
import { getDeployStore, getStore } from '@netlify/blobs';
import type { Config, Context } from '@netlify/functions';
import {
  SEARCH_LOG_STORE,
  asStoredSearchEvent,
  eventBlobKey,
  isBotUserAgent,
  readStoredEvents,
  requestOriginAllowed,
  resolveSearchLogRange,
  sanitiseSearchLog,
  utcDay,
  withReceivedAt,
  type SearchLogStore,
} from '../../src/lib/search-log.ts';
import { clientIp, json } from './_shared/http.ts';
import { searchLogAuthorised, searchLogRateHash, searchLogRateLimited, searchLogSalt } from './_shared/search-log.ts';

const MAX_BODY = 8_192;

export interface SearchLogContext {
  ip?: string;
  deploy?: { context?: string };
}

/**
 * Production appends to the site-wide `search-log` store. Every other deploy
 * context uses a deploy-scoped store of the same name, so a preview cannot
 * read or seed the live log.
 */
export function openSearchLogStore(deployContext?: string): SearchLogStore {
  const options = { name: SEARCH_LOG_STORE, consistency: 'strong' as const };
  if (deployContext === 'production') return getStore(options);
  return getDeployStore(options);
}

export default async function handler(req: Request, context: Context): Promise<Response> {
  return handleSearchLog(req, context);
}

export async function handleSearchLog(
  req: Request,
  context?: SearchLogContext,
  store?: SearchLogStore,
): Promise<Response> {
  if (req.method === 'GET') return readLog(req, context, store);
  if (req.method === 'POST') return writeLog(req, context, store);
  return json({ error: 'Method not allowed.' }, 405);
}

async function readLog(req: Request, context?: SearchLogContext, store?: SearchLogStore): Promise<Response> {
  if (!searchLogAuthorised(req.headers.get('authorization'))) {
    return json({ error: 'Unauthorised.' }, 401);
  }
  const url = new URL(req.url);
  const range = resolveSearchLogRange(url.searchParams.get('from'), url.searchParams.get('to'));
  if (!range.ok) return json({ error: range.error }, 400);
  try {
    const events = await readStoredEvents(store ?? openSearchLogStore(context?.deploy?.context), range.days);
    return json({ from: range.from, to: range.to, count: events.length, events });
  } catch {
    console.error('search-log read failed');
    return json({ error: 'The search log is unavailable.' }, 500);
  }
}

async function writeLog(req: Request, context?: SearchLogContext, store?: SearchLogStore): Promise<Response> {
  if (!requestOriginAllowed(req.headers.get('origin'), req.headers.get('referer'))) {
    return json({ error: 'Forbidden.' }, 403);
  }
  const contentType = req.headers.get('content-type');
  if (!contentType || contentType.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
    return json({ error: 'Send JSON.' }, 415);
  }

  let text: string;
  try {
    text = await req.text();
  } catch {
    return json({ error: 'Send JSON.' }, 400);
  }
  if (text.length > MAX_BODY) return json({ error: 'Payload too large.' }, 413);

  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch {
    return json({ error: 'Send JSON.' }, 400);
  }

  if (isBotUserAgent(req.headers.get('user-agent'))) return noContent();

  const clean = sanitiseSearchLog(parsed);
  if (!clean.ok) return json({ error: clean.error }, 400);

  const hash = searchLogRateHash(clientIp(req, context), searchLogSalt(), utcDay());
  if (searchLogRateLimited(hash)) return json({ error: 'Too many requests.' }, 429);

  const receivedAt = new Date().toISOString();
  const key = eventBlobKey(receivedAt, randomBytes(8).toString('hex'));
  const record = withReceivedAt(clean.event, receivedAt);
  if (!asStoredSearchEvent(record)) return json({ error: 'Invalid event.' }, 400);

  try {
    await (store ?? openSearchLogStore(context?.deploy?.context)).setJSON(key, record);
  } catch {
    console.error('search-log write failed');
    return json({ error: 'The search log is unavailable.' }, 500);
  }
  return noContent();
}

function noContent(): Response {
  return new Response(null, {
    status: 204,
    headers: {
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  });
}

export const config: Config = {
  path: '/api/search-log',
  method: ['GET', 'POST'],
};
