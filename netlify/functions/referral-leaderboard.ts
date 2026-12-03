import { renderLeaderboard, resolveLimit, resolveThreshold } from '../../src/lib/referral.ts';
import { BrevoError, leaderboardEntries } from './_shared/brevo.ts';
import { clientIp, demo, hasApiKey, json, rateLimited, readEnv, textResponse, upstream } from './_shared/http.ts';

export const config = {
  method: ['GET'],
};

interface FunctionContext {
  ip?: string;
}

interface CacheEntry {
  at: number;
  contentType: string;
  body: string;
}

const cache = new Map<string, CacheEntry>();
const CACHE_MS = 60_000;

export function clearLeaderboardCache(): void {
  cache.clear();
}

export default async function handler(req: Request, context?: FunctionContext): Promise<Response> {
  if (req.method !== 'GET') return json({ ok: false, error: 'Method not allowed.' }, 405);

  const url = new URL(req.url);
  const format = (url.searchParams.get('format') ?? 'json').toLowerCase();
  if (!['json', 'html', 'md', 'markdown'].includes(format)) {
    return json({ ok: false, error: 'Use format=json, format=html, or format=md.' }, 400);
  }
  const threshold = resolveThreshold(url.searchParams.get('min') ?? url.searchParams.get('threshold'), readEnv('LEADERBOARD_MIN_COUNT'));
  const limit = resolveLimit(url.searchParams.get('limit'));

  if (!hasApiKey()) {
    if (format === 'html') {
      return textResponse(
        '<p>Top Norfolk Referrers will appear here once the programme is connected.</p>\n',
        503,
        'text/html; charset=utf-8',
      );
    }
    if (format === 'md' || format === 'markdown') {
      return textResponse(
        'Top Norfolk Referrers will appear here once the programme is connected.\n',
        503,
        'text/markdown; charset=utf-8',
      );
    }
    return demo({ threshold, referrers: [] });
  }

  if (rateLimited(`leaderboard:${clientIp(req, context)}`, 60, 10 * 60 * 1000)) {
    return json({ ok: false, error: 'Too many requests. Please wait a minute and try again.' }, 429);
  }

  const cacheKey = `${format}:${threshold}:${limit}`;
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_MS) {
    return textResponse(hit.body, 200, hit.contentType, { 'access-control-allow-origin': '*' });
  }

  try {
    const entries = await leaderboardEntries(threshold);
    const rendered = renderLeaderboard(entries, threshold, format, new Date().toISOString(), limit);
    cache.set(cacheKey, { at: Date.now(), contentType: rendered.contentType, body: rendered.body });
    return textResponse(rendered.body, 200, rendered.contentType, { 'access-control-allow-origin': '*' });
  } catch (error) {
    if (error instanceof BrevoError) {
      console.error(`referral leaderboard upstream (${error.status})`);
      return upstream();
    }
    console.error('referral leaderboard failed');
    return json({ ok: false, error: 'Something went wrong. Please try again in a minute.' }, 500);
  }
}
