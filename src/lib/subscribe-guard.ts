/**
 * Signup spam checks shared by the subscribe function and the webhook's
 * direct-subscribe path. Nothing here talks to Brevo or to Blobs.
 *
 * Pages are static, so the load time is recorded in the browser when the
 * form script runs. It is never a build-time timestamp.
 */

export const MIN_SIGNUP_MS = 2_000;
export const MAX_SIGNUP_AGE_MS = 24 * 60 * 60 * 1000;
/** Phones are usually close to the server clock. A few minutes of drift is normal. */
export const SIGNUP_CLOCK_SKEW_MS = 2 * 60 * 1000;
export const SIGNUP_NAME_MAX = 80;

export const SIGNUP_TOO_FAST = 'Please wait a moment and try again.';
export const SIGNUP_REFRESH = 'Please refresh the page and try again.';
export const SIGNUP_EMAIL = 'Enter a valid email address.';
export const SIGNUP_NAME = 'Please check the name and try again.';
export const SIGNUP_CONSENT = 'Tick the box to get the email every Thursday evening.';
export const SIGNUP_ORIGIN = 'Please use the signup form on this website.';

const HONEYPOT_FIELDS = ['website', 'company', 'email_address_check'] as const;

const PRODUCTION_HOSTS = new Set(['littleweekender.co.uk', 'www.littleweekender.co.uk']);

const EMAIL =
  /^[a-z0-9](?:[a-z0-9._%+-]{0,62}[a-z0-9])?@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;

const NAME_URL = /(?:https?:\/\/|www\.|javascript:)/i;
const NAME_DOMAIN = /\b[a-z0-9-]+\.[a-z]{2,}\b/i;
const CONTROL = /[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\uFEFF]/;

export type SignupDecision =
  | { action: 'accept'; email: string; firstName: string }
  | { action: 'silent' }
  | { action: 'reject'; status: number; error: string };

export function evaluateSignup(input: {
  body: Record<string, unknown>;
  origin: string | null;
  referer: string | null;
  now?: number;
}): SignupDecision {
  if (honeypotTripped(input.body)) return { action: 'silent' };

  if (!signupOriginAllowed(input.origin, input.referer)) {
    return { action: 'reject', status: 403, error: SIGNUP_ORIGIN };
  }

  const timing = checkSignupTiming(timingInput(input.body), input.now ?? Date.now());
  if (timing === 'too-fast') return { action: 'reject', status: 400, error: SIGNUP_TOO_FAST };
  if (timing === 'refresh') return { action: 'reject', status: 400, error: SIGNUP_REFRESH };

  const name = readName(input.body);
  if (!name.ok) return { action: 'reject', status: 400, error: SIGNUP_NAME };

  const payload = checkSignupPayload(readEmail(input.body), name.value);
  if (!payload.ok) return { action: 'reject', status: 400, error: payload.error };

  if (!hasConsent(input.body)) return { action: 'reject', status: 400, error: SIGNUP_CONSENT };

  return { action: 'accept', email: payload.email, firstName: payload.firstName };
}

export function honeypotTripped(body: Record<string, unknown>): boolean {
  return HONEYPOT_FIELDS.some((key) => fieldTripped(body[key]));
}

/**
 * Allow the live site, www, any Netlify deploy preview (`*.netlify.app`),
 * and localhost in dev. A present Origin header wins. Referer is only used
 * when Origin is missing. Both missing is rejected.
 */
export function signupOriginAllowed(originHeader: string | null, refererHeader: string | null): boolean {
  const origin = (originHeader ?? '').trim();
  if (origin && origin.toLowerCase() !== 'null') return isAllowedSignupUrl(origin);
  const referer = (refererHeader ?? '').trim();
  if (!referer || referer.toLowerCase() === 'null') return false;
  return isAllowedSignupUrl(referer);
}

export function checkSignupTiming(value: unknown, now = Date.now()): 'ok' | 'too-fast' | 'refresh' {
  const raw = readTiming(value);
  if (!/^\d{12,13}$/.test(raw)) return 'refresh';
  const started = Number(raw);
  if (!Number.isSafeInteger(started)) return 'refresh';
  if (started > now + SIGNUP_CLOCK_SKEW_MS) return 'refresh';
  if (now - started > MAX_SIGNUP_AGE_MS) return 'refresh';
  if (now - started < MIN_SIGNUP_MS) return 'too-fast';
  return 'ok';
}

export function checkSignupPayload(
  emailRaw: string,
  nameRaw: string,
): { ok: true; email: string; firstName: string } | { ok: false; error: string } {
  const email = emailRaw.trim().toLowerCase().replace(/\.$/, '');
  if (
    email.length < 3 ||
    email.length > 254 ||
    CONTROL.test(email) ||
    email.includes('..') ||
    !EMAIL.test(email)
  ) {
    return { ok: false, error: SIGNUP_EMAIL };
  }

  const firstName = nameRaw.trim().replace(/\s+/g, ' ');
  if (!firstName) return { ok: true, email, firstName: '' };
  if (
    firstName.length > SIGNUP_NAME_MAX ||
    CONTROL.test(firstName) ||
    /[<>]/.test(firstName) ||
    /&lt;|&#/i.test(firstName) ||
    NAME_URL.test(firstName) ||
    NAME_DOMAIN.test(firstName)
  ) {
    return { ok: false, error: SIGNUP_NAME };
  }
  return { ok: true, email, firstName };
}

function fieldTripped(value: unknown): boolean {
  if (typeof value === 'string') return value.trim() !== '';
  if (Array.isArray(value)) return value.some((item) => fieldTripped(item));
  return value != null && value !== false;
}

function isAllowedSignupUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]') {
    return url.protocol === 'http:' || url.protocol === 'https:';
  }
  if (url.protocol !== 'https:') return false;
  if (PRODUCTION_HOSTS.has(host)) return true;
  return host === 'netlify.app' || host.endsWith('.netlify.app');
}

function timingInput(body: Record<string, unknown>): unknown {
  if (Object.prototype.hasOwnProperty.call(body, 'loaded_at')) return body.loaded_at;
  if (Object.prototype.hasOwnProperty.call(body, 'signup_loaded')) return body.signup_loaded;
  return undefined;
}

function readTiming(value: unknown): string {
  if (typeof value === 'number' && Number.isSafeInteger(value)) return String(value);
  if (typeof value === 'string') return value.trim();
  return '';
}

function readEmail(body: Record<string, unknown>): string {
  for (const key of ['EMAIL', 'email', 'Email']) {
    const value = body[key];
    if (typeof value === 'string') return value;
  }
  return '';
}

function readName(body: Record<string, unknown>): { ok: true; value: string } | { ok: false } {
  let seen = false;
  let value: unknown = '';
  for (const key of ['FIRSTNAME', 'firstName', 'firstname']) {
    if (!Object.prototype.hasOwnProperty.call(body, key)) continue;
    seen = true;
    const next = body[key];
    if (typeof next === 'string' && next.trim()) {
      value = next;
      break;
    }
    value = next;
  }
  if (!seen || value == null || value === '') return { ok: true, value: '' };
  if (typeof value !== 'string') return { ok: false };
  return { ok: true, value };
}

function hasConsent(body: Record<string, unknown>): boolean {
  const value = body.consent ?? body.CONSENT ?? body.optIn;
  return value === true || value === 'yes' || value === 'on' || value === '1' || value === 'true';
}
