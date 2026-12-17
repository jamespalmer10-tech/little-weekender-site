import { escapeHtml, referralUrl } from '../../src/lib/referral.ts';
import { evaluateSignup } from '../../src/lib/subscribe-guard.ts';
import { BrevoError, processConfirmedContact, subscribeContact } from './_shared/brevo.ts';
import { clientIp, demo, hasApiKey, json, readEnv, redirect, secretsMatch, upstream } from './_shared/http.ts';
import { openSubscribeRateStore, signupRateLimited, subscribeRateKey } from './_shared/subscribe-rate.ts';

export const config = {
  method: ['POST'],
};

interface FunctionContext {
  ip?: string;
  deploy?: { context?: string };
}

export default async function handler(req: Request, context?: FunctionContext): Promise<Response> {
  if (req.method !== 'POST') return json({ ok: false, error: 'Method not allowed.' }, 405);
  if (!hasApiKey()) return demo();

  let payload: unknown;
  const contentType = req.headers.get('content-type') ?? '';
  try {
    payload = await readPayload(req, contentType);
  } catch (error) {
    if (error instanceof PayloadTooLarge) return json({ ok: false, error: 'Payload too large.' }, 413);
    return json({ ok: false, error: 'We couldn’t read that request.' }, 400);
  }

  const html = wantsHtml(req, contentType);

  try {
    if (Array.isArray(payload)) {
      const denied = denyWebhook(req);
      if (denied) return denied;
      for (const item of payload) {
        const record = asRecord(item);
        if (record) await handleEvent(record);
      }
      return json({ ok: true });
    }

    const record = asRecord(payload) ?? {};
    if (normaliseEvent(record.event)) {
      const denied = denyWebhook(req);
      if (denied) return denied;
      const result = await handleEvent(record);
      return json({ ok: true, credited: result.credited, reason: result.reason });
    }

    return await handleSubscribe(req, record, html, context);
  } catch (error) {
    if (error instanceof BrevoError) {
      console.error(`referral webhook upstream (${error.status})`);
      const message = 'The referral programme is busy. Please try again in a minute.';
      return html ? htmlMessage(message, 502) : upstream();
    }
    console.error('referral webhook failed');
    const message = 'Something went wrong. Please try again in a minute.';
    return html ? htmlMessage(message, 500) : json({ ok: false, error: message }, 500);
  }
}

function denyWebhook(req: Request): Response | null {
  const expected = readEnv('BREVO_WEBHOOK_SECRET');
  if (!expected) return null;

  const fromHeader = headerSecret(req);
  if (fromHeader) {
    return secretsMatch(expected, fromHeader) ? null : webhookUnauthorized();
  }

  if (querySecretAllowed()) {
    const fromQuery = querySecret(req);
    if (fromQuery) {
      // The fallback is temporary. Do not include the secret, the request URL, or headers.
      console.warn(
        'referral webhook: secret was read from the query string. Send Authorization: Bearer or X-Webhook-Secret, rotate BREVO_WEBHOOK_SECRET, then set BREVO_WEBHOOK_ALLOW_QUERY_SECRET to false.',
      );
      return secretsMatch(expected, fromQuery) ? null : webhookUnauthorized();
    }
  }

  return webhookUnauthorized();
}

function webhookUnauthorized(): Response {
  return json({ ok: false, error: 'Webhook secret did not match.' }, 401);
}

function querySecretAllowed(): boolean {
  return readEnv('BREVO_WEBHOOK_ALLOW_QUERY_SECRET').toLowerCase() === 'true';
}

function headerSecret(req: Request): string {
  const authorization = (req.headers.get('authorization') ?? '').trim();
  const bearer = /^Bearer\s+(\S+)$/i.exec(authorization);
  if (bearer?.[1]) return bearer[1];
  const custom = (req.headers.get('x-webhook-secret') ?? '').trim();
  if (custom) return custom;
  return (req.headers.get('x-brevo-webhook-secret') ?? '').trim();
}

function querySecret(req: Request): string {
  const url = new URL(req.url);
  return (url.searchParams.get('secret') ?? url.searchParams.get('token') ?? '').trim();
}

async function handleEvent(body: Record<string, unknown>): Promise<{ credited: boolean; reason: string }> {
  const eventName = normaliseEvent(body.event);
  // List addition is the single opt-in trigger. contact_created and contact_updated
  // can arrive for the same person; REFERRAL_CREDITED lets only one of them count.
  if (eventName !== 'listaddition' && eventName !== 'contactupdated' && eventName !== 'contactcreated') {
    return { credited: false, reason: 'ignored' };
  }
  const email = extractEmail(body);
  if (!isPlausibleEmail(email)) return { credited: false, reason: 'ignored' };
  return processConfirmedContact(email, { eventName, eventListIds: eventListIds(body) });
}

async function handleSubscribe(
  req: Request,
  body: Record<string, unknown>,
  html: boolean,
  context?: FunctionContext,
): Promise<Response> {
  const decision = evaluateSignup({
    body,
    origin: req.headers.get('origin'),
    referer: req.headers.get('referer'),
  });
  if (decision.action === 'silent') {
    if (!html) return json({ ok: true });
    return redirect(new URL('/thank-you/', new URL(req.url).origin).toString());
  }
  if (decision.action === 'reject') {
    return html ? htmlMessage(decision.error, decision.status) : json({ ok: false, error: decision.error }, decision.status);
  }

  const store = await openSubscribeRateStore(context?.deploy?.context);
  if (await signupRateLimited(subscribeRateKey(clientIp(req, context)), store)) {
    const message = 'Please wait a while and try again.';
    return html ? htmlMessage(message, 429) : json({ ok: false, error: message }, 429);
  }

  const result = await subscribeContact({
    email: decision.email,
    firstName: decision.firstName,
    referredBy: stringField(body, ['REFERRED_BY', 'ref', 'referredBy']),
    origin: new URL(req.url).origin,
  });
  if (html) {
    const dest = new URL('/thank-you/', new URL(req.url).origin);
    if (result.created && result.code) dest.searchParams.set('code', result.code);
    return redirect(dest.toString());
  }
  return json({
    ok: true,
    code: result.code,
    referralUrl: result.code ? referralUrl(result.code) : '',
    credited: result.credited,
  });
}

function eventListIds(body: Record<string, unknown>): number[] {
  const raw = body.list_id ?? body.listId ?? body.list_ids ?? body.listIds;
  const values = Array.isArray(raw) ? raw : raw == null ? [] : [raw];
  return values.map((value) => Number(value)).filter((value) => Number.isInteger(value) && value > 0);
}

function extractEmail(body: Record<string, unknown>): string {
  for (const key of ['email', 'email_id', 'Email', 'EMAIL']) {
    const value = body[key];
    if (typeof value === 'string' && value.includes('@')) return value.trim().toLowerCase();
  }
  const content = body.content;
  const records = Array.isArray(content) ? content : content ? [content] : [];
  for (const item of records) {
    const record = asRecord(item);
    const email = record?.email;
    if (typeof email === 'string' && email.includes('@')) return email.trim().toLowerCase();
  }
  return '';
}

function normaliseEvent(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.toLowerCase().replace(/[^a-z]/g, '');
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

function wantsHtml(req: Request, contentType: string): boolean {
  if (contentType.includes('application/x-www-form-urlencoded') || contentType.includes('multipart/form-data')) {
    return true;
  }
  return (req.headers.get('accept') ?? '').includes('text/html');
}

function htmlMessage(message: string, status: number): Response {
  const safe = escapeHtml(message);
  return new Response(
    `<!doctype html><html lang="en-GB"><meta charset="utf-8"><title>Little Weekender</title><p>${safe}</p><p><a href="/subscribe/">Back to subscribe</a></p></html>`,
    { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } },
  );
}

class PayloadTooLarge extends Error {
  constructor() {
    super('payload');
    this.name = 'PayloadTooLarge';
  }
}

async function readPayload(req: Request, contentType: string): Promise<unknown> {
  if (contentType.includes('application/x-www-form-urlencoded') || contentType.includes('multipart/form-data')) {
    const form = await req.formData();
    const obj: Record<string, string> = {};
    for (const [key, value] of form.entries()) {
      if (typeof value === 'string') obj[key] = value;
    }
    return obj;
  }
  const text = await req.text();
  if (text.length > 1_000_000) throw new PayloadTooLarge();
  if (!text.trim()) return {};
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Error('bad json');
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}
