import { createHash, randomBytes } from 'node:crypto';
import { isValidReferralCode, referralUrl } from '../../src/lib/referral.ts';
import { BrevoError, readListId, subscribeContact } from './_shared/brevo.ts';
import { clientIp, hasApiKey, json, rateLimited, readEnv, redirect, upstream } from './_shared/http.ts';

export const config = {
  method: ['POST'],
};

const HOUR_MS = 60 * 60 * 1000;
const LIMIT = 10;

let runtimeSalt = '';
let warnedMissingSalt = false;

/** In-memory rate-limit key. The IP is not stored. */
export function subscribeRateKey(ip: string, salt = subscribeSalt()): string {
  return createHash('sha256').update(`${salt}|subscribe|${ip}`).digest('hex');
}

interface FunctionContext {
  ip?: string;
}

export default async function handler(req: Request, context?: FunctionContext): Promise<Response> {
  if (req.method !== 'POST') return json({ ok: false, error: 'Method not allowed.' }, 405);
  const contentType = req.headers.get('content-type') ?? '';
  const html = wantsHtml(req, contentType);
  const origin = new URL(req.url).origin;

  let body: Record<string, unknown>;
  try {
    body = await readBody(req, contentType);
  } catch (error) {
    const tooBig = error instanceof PayloadTooLarge;
    return respond(html, { ok: false, error: tooBig ? 'Payload too large.' : 'We couldn’t read that request.' }, tooBig ? 413 : 400, '', origin);
  }

  const ip = clientIp(req, context);
  if (rateLimited(subscribeRateKey(ip), LIMIT, HOUR_MS)) {
    return respond(html, { ok: false, error: 'Please wait a while and try again.' }, 429, '', origin);
  }

  if (honeypotTripped(body.email_address_check) || honeypotTripped(body.website)) {
    return respond(html, { ok: true }, 200, '', origin);
  }

  const email = stringField(body, ['EMAIL', 'email', 'Email']).toLowerCase();
  if (!isPlausibleEmail(email)) return respond(html, { ok: false, error: 'Enter a valid email address.' }, 400, '', origin);
  if (!hasConsent(body)) return respond(html, { ok: false, error: 'Tick the box to get the email every Thursday evening.' }, 400, '', origin);
  if (!hasApiKey() || !readListId()) {
    return respond(html, { ok: false, error: 'Signup isn’t available just now.' }, 503, '', origin);
  }

  try {
    const result = await subscribeContact({
      email,
      firstName: stringField(body, ['FIRSTNAME', 'firstName', 'firstname']),
      referredBy: stringField(body, ['REFERRED_BY', 'ref', 'referredBy']),
      origin,
    });
    const code = result.created && isValidReferralCode(result.code) ? result.code : '';
    return respond(
      html,
      { ok: true, ...(code ? { code, referralUrl: referralUrl(code) } : {}) },
      200,
      code,
      origin,
    );
  } catch (error) {
    if (error instanceof BrevoError) {
      console.error(`subscribe upstream (${error.status})`);
      return html
        ? respond(html, { ok: false, error: 'Signup isn’t available just now.' }, 502, '', origin)
        : upstream();
    }
    console.error('subscribe failed');
    return respond(html, { ok: false, error: 'Something went wrong. Please try again in a minute.' }, 500, '', origin);
  }
}

function respond(
  html: boolean,
  data: { ok: boolean; error?: string; code?: string; referralUrl?: string },
  status: number,
  code: string,
  origin: string,
): Response {
  if (!html) return json(data, status);
  if (!data.ok) {
    const safe = data.error
      ? data.error.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      : 'Something went wrong.';
    return new Response(
      `<!doctype html><html lang="en-GB"><meta charset="utf-8"><title>Little Weekender</title><p>${safe}</p><p><a href="/subscribe/">Back to subscribe</a></p></html>`,
      { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } },
    );
  }
  const dest = new URL('/thank-you/', origin);
  if (code) dest.searchParams.set('code', code);
  return redirect(dest.toString());
}

function wantsHtml(req: Request, contentType: string): boolean {
  if ((req.headers.get('accept') ?? '').includes('application/json')) return false;
  return (
    contentType.includes('application/x-www-form-urlencoded') ||
    contentType.includes('multipart/form-data') ||
    (req.headers.get('accept') ?? '').includes('text/html')
  );
}

async function readBody(req: Request, contentType: string): Promise<Record<string, unknown>> {
  if (contentType.includes('application/x-www-form-urlencoded') || contentType.includes('multipart/form-data')) {
    const form = await req.formData();
    const obj: Record<string, string> = {};
    for (const [key, value] of form.entries()) {
      if (typeof value === 'string') obj[key] = value;
    }
    return obj;
  }
  const text = await req.text();
  if (text.length > 20_000) throw new PayloadTooLarge();
  if (!text.trim()) return {};
  const parsed: unknown = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  return parsed as Record<string, unknown>;
}

function honeypotTripped(value: unknown): boolean {
  if (typeof value === 'string') return value.trim() !== '';
  return value != null && value !== false;
}

function hasConsent(body: Record<string, unknown>): boolean {
  const value = body.consent ?? body.CONSENT ?? body.optIn;
  return value === true || value === 'yes' || value === 'on' || value === '1' || value === 'true';
}

function stringField(body: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = body[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

function isPlausibleEmail(email: string): boolean {
  if (email.length < 3 || email.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function subscribeSalt(): string {
  const configured = readEnv('SUBSCRIBE_IP_SALT');
  if (configured) return configured;
  if (!runtimeSalt) {
    runtimeSalt = randomBytes(32).toString('hex');
    if (!warnedMissingSalt) {
      warnedMissingSalt = true;
      console.warn('SUBSCRIBE_IP_SALT is unset. Signup rate limiting is using a process-local salt.');
    }
  }
  return runtimeSalt;
}

class PayloadTooLarge extends Error {
  constructor() {
    super('payload');
    this.name = 'PayloadTooLarge';
  }
}
