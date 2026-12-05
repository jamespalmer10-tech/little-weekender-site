import { createHash, timingSafeEqual } from 'node:crypto';
import { readEnv } from './http.ts';

/** Used only when SEARCH_LOG_IP_SALT is unset. Not a secret. Set the env var. */
export const FALLBACK_SEARCH_LOG_IP_SALT = 'lw-search-log-unset-salt';

const HOUR_MS = 60 * 60 * 1000;
const RATE_LIMIT = 60;
const buckets = new Map<string, number[]>();
let warnedMissingSalt = false;

export function bearerToken(header: string | null): string {
  if (!header) return '';
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match?.[1] ?? '';
}

/**
 * Constant-time compare of SHA-256 digests, so a length mismatch does not
 * return early. An unset expected token never matches.
 */
export function tokenMatches(expected: string, provided: string): boolean {
  if (!expected) return false;
  const left = createHash('sha256').update(expected).digest();
  const right = createHash('sha256').update(provided).digest();
  return timingSafeEqual(left, right);
}

export function searchLogAuthorised(authorization: string | null, expected = readEnv('SEARCH_LOG_READ_TOKEN')): boolean {
  return tokenMatches(expected, bearerToken(authorization));
}

export function searchLogSalt(): string {
  const configured = readEnv('SEARCH_LOG_IP_SALT');
  if (configured) return configured;
  if (!warnedMissingSalt) {
    warnedMissingSalt = true;
    console.warn('SEARCH_LOG_IP_SALT is unset. Search-log rate limiting is using the built-in fallback salt.');
  }
  return FALLBACK_SEARCH_LOG_IP_SALT;
}

/** Salted daily hash. The hash is a rate-limit key only. It is never stored in the log. */
export function searchLogRateHash(ip: string, salt: string, day: string): string {
  return createHash('sha256').update(`${salt}|${day}|${ip}`).digest('hex');
}

/**
 * In-memory best effort: 60 events per rolling hour for one hash, inside this
 * function instance. Not shared across instances, and not written to Blobs.
 */
export function searchLogRateLimited(hash: string, now = Date.now()): boolean {
  const recent = (buckets.get(hash) ?? []).filter((stamp) => now - stamp < HOUR_MS);
  recent.push(now);
  buckets.set(hash, recent);
  if (buckets.size > 5000) {
    for (const [key, stamps] of buckets) {
      if (stamps.every((stamp) => now - stamp >= HOUR_MS)) buckets.delete(key);
    }
  }
  return recent.length > RATE_LIMIT;
}

export function resetSearchLogRates(): void {
  buckets.clear();
  warnedMissingSalt = false;
}
