import { isValidReferralCode, normaliseReferralCode, sanitiseHttpUrl, sanitiseLabel } from '../../src/lib/referral.ts';
import { BrevoError, lookupStatus, saveLeaderboardPrefs } from './_shared/brevo.ts';
import { clientIp, demo, hasApiKey, json, rateLimited, upstream } from './_shared/http.ts';

export const config = {
  method: ['GET', 'POST'],
};

interface FunctionContext {
  ip?: string;
}

export default async function handler(req: Request, context?: FunctionContext): Promise<Response> {
  if (req.method !== 'GET' && req.method !== 'POST') return json({ ok: false, error: 'Method not allowed.' }, 405);
  if (!hasApiKey()) return demo();

  const ip = clientIp(req, context);
  const limit = req.method === 'POST' ? 20 : 60;
  if (rateLimited(`status:${ip}`, limit, 10 * 60 * 1000)) {
    return json({ ok: false, error: 'Too many requests. Please wait a minute and try again.' }, 429);
  }

  try {
    if (req.method === 'GET') return await handleGet(req);
    return await handlePost(req);
  } catch (error) {
    if (error instanceof BrevoError) {
      console.error(`referral status upstream (${error.status})`);
      return upstream();
    }
    console.error('referral status failed');
    return json({ ok: false, error: 'Something went wrong. Please try again in a minute.' }, 500);
  }
}

async function handleGet(req: Request): Promise<Response> {
  const code = normaliseReferralCode(new URL(req.url).searchParams.get('code') ?? '');
  if (!code) return json({ ok: false, error: 'That code doesn’t look right.' }, 400);
  const status = await lookupStatus(code);
  if (!status) return json({ ok: false, error: 'We couldn’t find that referral code.' }, 404);
  return json({ ok: true, ...status });
}

async function handlePost(req: Request): Promise<Response> {
  let body: Record<string, unknown>;
  try {
    const text = await req.text();
    if (text.length > 20_000) return json({ ok: false, error: 'Payload too large.' }, 413);
    const parsed = text.trim() ? (JSON.parse(text) as unknown) : {};
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return json({ ok: false, error: 'Send the leaderboard choices as JSON.' }, 400);
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return json({ ok: false, error: 'Send the leaderboard choices as JSON.' }, 400);
  }

  const fromQuery = normaliseReferralCode(new URL(req.url).searchParams.get('code') ?? '');
  const fromBody = normaliseReferralCode(typeof body.code === 'string' ? body.code : '');
  if (fromQuery && fromBody && fromQuery !== fromBody) {
    return json({ ok: false, error: 'That code doesn’t look right.' }, 400);
  }
  const code = fromBody || fromQuery;
  if (!code || !isValidReferralCode(code)) return json({ ok: false, error: 'That code doesn’t look right.' }, 400);

  const optIn = parseOptInInput(body.optIn ?? body.leaderboardOptIn);
  if (optIn === null) return json({ ok: false, error: 'Say whether you want to be on the list.' }, 400);

  const nameRaw = typeof body.name === 'string' ? body.name : '';
  const townRaw = typeof body.town === 'string' ? body.town : '';
  const linkRaw = typeof body.link === 'string' ? body.link : '';
  const name = sanitiseLabel(nameRaw, 40);
  const town = sanitiseLabel(townRaw, 40);
  const link = sanitiseHttpUrl(linkRaw);
  if (nameRaw.trim() && !name) {
    return json({ ok: false, error: 'Use a first name, not an email address or a web link.' }, 400);
  }
  if (townRaw.trim() && !town) {
    return json({ ok: false, error: 'Use a town name, not an email address or a web link.' }, 400);
  }
  if (linkRaw.trim() && !link) return json({ ok: false, error: 'Use an http or https link.' }, 400);

  const status = await saveLeaderboardPrefs(code, { optIn, name, town, link });
  if (!status) return json({ ok: false, error: 'We couldn’t find that referral code.' }, 404);
  return json({ ok: true, ...status });
}

function parseOptInInput(value: unknown): boolean | null {
  if (typeof value === 'boolean') return value;
  if (value === 1 || value === '1' || value === 'true' || value === 'yes' || value === 'on') return true;
  if (value === 0 || value === '0' || value === 'false' || value === 'no' || value === 'off') return false;
  return null;
}
