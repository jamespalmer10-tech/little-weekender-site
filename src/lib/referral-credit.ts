/**
 * Pure fraud and credit decisions. The Netlify function applies the result.
 * Kept off the public pages so the disposable-domain list stays server-side.
 */

import { isValidReferralCode, normaliseReferralCode } from './referral.ts';

export const BURST_LIMIT = 5;
export const BURST_WINDOW_MS = 10 * 60 * 1000;
export const DAY_LIMIT = 30;
export const DAY_WINDOW_MS = 24 * 60 * 60 * 1000;
export const ATTRIBUTION_WINDOW_MS = 60 * 24 * 60 * 60 * 1000;

const DISPOSABLE_DOMAINS = new Set([
  '10minutemail.com',
  '10minutemail.net',
  '33mail.com',
  'burnermail.io',
  'byom.de',
  'discard.email',
  'discardmail.com',
  'dispostable.com',
  'dodgit.com',
  'dropmail.me',
  'emailfake.com',
  'emailondeck.com',
  'fakemail.net',
  'fakemailgenerator.com',
  'fakeinbox.com',
  'generator.email',
  'getairmail.com',
  'getnada.com',
  'grr.la',
  'guerrillamail.biz',
  'guerrillamail.com',
  'guerrillamail.de',
  'guerrillamail.info',
  'guerrillamail.net',
  'guerrillamail.org',
  'guerrillamailblock.com',
  'inboxkitten.com',
  'incognitomail.org',
  'jetable.org',
  'mailinator.com',
  'mailinator.net',
  'mailinator.org',
  'maildrop.cc',
  'mailforspam.com',
  'mailnesia.com',
  'mailnull.com',
  'mailpoof.com',
  'meltmail.com',
  'mintemail.com',
  'moakt.com',
  'mohmal.com',
  'mytemp.email',
  'safetymail.info',
  'sharklasers.com',
  'spam4.me',
  'spambox.us',
  'spamdecoy.net',
  'spamgob.com',
  'spamgourmet.com',
  'spamgourmet.net',
  'tempail.com',
  'tempinbox.com',
  'temp-mail.io',
  'temp-mail.org',
  'tempmail.com',
  'tempmail.email',
  'tempmail.net',
  'throwaway.email',
  'throwawaymail.com',
  'tmpmail.net',
  'tmpmail.org',
  'trash-mail.com',
  'trashmail.com',
  'trashmail.de',
  'trashmail.net',
  'trashmail.org',
  'trashymail.com',
  'yopmail.com',
  'yopmail.fr',
  'yopmail.net',
]);

export type CreditAction = 'credit' | 'reject' | 'hold' | 'skip';

export interface CreditInput {
  email: string;
  ownCode: string;
  referredBy: string;
  referrerEmail: string;
  referrerFound: boolean;
  alreadyProcessed: boolean;
  createdAtMs: number | null;
  nowMs: number;
  recentCreditMs: number[];
  disposable: boolean;
}

export interface CreditDecision {
  action: CreditAction;
  reason: string;
}

export function isDisposableEmail(email: string): boolean {
  const at = email.lastIndexOf('@');
  if (at < 1 || at === email.length - 1) return true;
  const domain = email
    .slice(at + 1)
    .trim()
    .toLowerCase()
    .replace(/\.+$/, '');
  if (!domain || domain.includes(' ') || !domain.includes('.')) return true;
  if (DISPOSABLE_DOMAINS.has(domain)) return true;
  const parts = domain.split('.');
  if (parts.length > 2 && DISPOSABLE_DOMAINS.has(parts.slice(-2).join('.'))) return true;
  return false;
}

export function isCreditedFlag(value: unknown): boolean {
  if (value === true || value === 1) return true;
  if (typeof value === 'string') {
    const flag = value.trim().toLowerCase();
    return flag === 'true' || flag === 'yes' || flag === '1' || flag === 'held';
  }
  return false;
}

export function parseCreditLog(value: unknown): number[] {
  if (typeof value !== 'string' || !value.trim()) return [];
  return value
    .split(',')
    .map((part) => Number(part.trim()))
    .filter((n) => Number.isFinite(n) && n > 0)
    .slice(-20);
}

export function formatCreditLog(stamps: number[], now: number): string {
  const cutoff = now - DAY_WINDOW_MS;
  return stamps
    .filter((stamp) => stamp >= cutoff)
    .slice(-20)
    .join(',');
}

export function decideCredit(input: CreditInput): CreditDecision {
  if (input.alreadyProcessed) return { action: 'skip', reason: 'already-processed' };
  const referredBy = normaliseReferralCode(input.referredBy);
  if (!input.referredBy.trim()) return { action: 'skip', reason: 'no-referrer' };
  if (!referredBy || !isValidReferralCode(referredBy)) return { action: 'skip', reason: 'invalid-code' };
  if (input.disposable || isDisposableEmail(input.email)) return { action: 'reject', reason: 'disposable-email' };
  if (input.ownCode && referredBy === input.ownCode.toUpperCase()) return { action: 'reject', reason: 'self-code' };
  if (
    input.referrerEmail &&
    input.email &&
    input.referrerEmail.trim().toLowerCase() === input.email.trim().toLowerCase()
  ) {
    return { action: 'reject', reason: 'self-email' };
  }
  if (input.createdAtMs !== null && input.nowMs - input.createdAtMs > ATTRIBUTION_WINDOW_MS) {
    return { action: 'reject', reason: 'existing-subscriber' };
  }
  if (!input.referrerFound) return { action: 'skip', reason: 'unknown-code' };
  const recent = input.recentCreditMs.filter((stamp) => input.nowMs - stamp < BURST_WINDOW_MS);
  const day = input.recentCreditMs.filter((stamp) => input.nowMs - stamp < DAY_WINDOW_MS);
  if (recent.length >= BURST_LIMIT || day.length >= DAY_LIMIT) return { action: 'hold', reason: 'burst' };
  return { action: 'credit', reason: 'confirmed' };
}
