import { isValidReferralCode, referralUrl } from '../../src/lib/referral.ts';
import { evaluateSignup } from '../../src/lib/subscribe-guard.ts';
import { BrevoError, readListId, subscribeContact } from './_shared/brevo.ts';
import { clientIp, hasApiKey, json, redirect, upstream } from './_shared/http.ts';
import {
  openSubscribeRateStore,
  signupRateLimited,
  subscribeRateKey,
  type SubscribeRateStore,
} from './_shared/subscribe-rate.ts';

export { subscribeRateKey };

export const config = {
  method: ['POST'],
};

interface FunctionContext {
  ip?: string;
  deploy?: { context?: string };
}

export default async function handler(
  req: Request,
  context?: FunctionContext,
  rateStore?: SubscribeRateStore | null,
): Promise<Response> {
  if (req.method !== 'POST') return json({ ok: false, error: 'Method not allowed.' }, 405);
  const contentType = req.headers.get('content-type') ?? '';
  const html = wantsHtml(req, contentType);
  const pageOrigin = new URL(req.url).origin;

  let body: Record<string, unknown>;
  try {
    body = await readBody(req, contentType);
  } catch (error) {
    const tooBig = error instanceof PayloadTooLarge;
    return respond(
      html,
      { ok: false, error: tooBig ? 'Payload too large.' : 'We couldn’t read that request.' },
      tooBig ? 413 : 400,
      '',
      pageOrigin,
    );
  }

  const decision = evaluateSignup({
    body,
    origin: req.headers.get('origin'),
    referer: req.headers.get('referer'),
  });
  if (decision.action === 'silent') return respond(html, { ok: true }, 200, '', pageOrigin);
  if (decision.action === 'reject') {
    return respond(html, { ok: false, error: decision.error }, decision.status, '', pageOrigin);
  }

  const store = rateStore === undefined ? await openSubscribeRateStore(context?.deploy?.context) : rateStore;
  if (await signupRateLimited(subscribeRateKey(clientIp(req, context)), store)) {
    return respond(html, { ok: false, error: 'Please wait a while and try again.' }, 429, '', pageOrigin);
  }

  if (!hasApiKey() || !readListId()) {
    return respond(html, { ok: false, error: 'Signup isn’t available just now.' }, 503, '', pageOrigin);
  }

  try {
    const result = await subscribeContact({
      email: decision.email,
      firstName: decision.firstName,
      referredBy: stringField(body, ['REFERRED_BY', 'ref', 'referredBy']),
      origin: pageOrigin,
    });
    const code = result.created && isValidReferralCode(result.code) ? result.code : '';
    return respond(
      html,
      { ok: true, ...(code ? { code, referralUrl: referralUrl(code) } : {}) },
      200,
      code,
      pageOrigin,
    );
  } catch (error) {
    if (error instanceof BrevoError) {
      console.error(`subscribe upstream (${error.status})`);
      return html
        ? respond(html, { ok: false, error: 'Signup isn’t available just now.' }, 502, '', pageOrigin)
        : upstream();
    }
    console.error('subscribe failed');
    return respond(html, { ok: false, error: 'Something went wrong. Please try again in a minute.' }, 500, '', pageOrigin);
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

function stringField(body: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = body[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

class PayloadTooLarge extends Error {
  constructor() {
    super('payload');
    this.name = 'PayloadTooLarge';
  }
}
