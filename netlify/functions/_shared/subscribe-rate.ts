import { createHash, randomBytes } from 'node:crypto';
import { rateLimited, readEnv } from './http.ts';

/** Rolling window for one salted IP hash. The address itself is not stored. */
export const SIGNUP_RATE_LIMIT = 10;
export const SIGNUP_RATE_WINDOW_MS = 60 * 60 * 1000;
export const SUBSCRIBE_RATE_STORE = 'subscribe-rate';

export interface SubscribeRateStore {
  get(key: string, options: { type: 'json' }): Promise<unknown>;
  setJSON(key: string, value: unknown): Promise<unknown>;
}

let runtimeSalt = '';
let warnedMissingSalt = false;

export function subscribeSalt(): string {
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

/** In-memory and Blobs rate-limit key. The IP is not stored. */
export function subscribeRateKey(ip: string, salt = subscribeSalt()): string {
  return createHash('sha256').update(`${salt}|subscribe|${ip}`).digest('hex');
}

/**
 * Shared Blobs counter, with the in-memory bucket as a backstop.
 * A store error fails open so a parent is not blocked when Blobs blips.
 * The in-memory limit still applies inside this function instance.
 */
export async function signupRateLimited(
  key: string,
  store: SubscribeRateStore | null,
  now = Date.now(),
): Promise<boolean> {
  let shared = false;
  let sharedOk = false;
  if (store) {
    try {
      shared = await sharedRateLimited(store, key, now);
      sharedOk = true;
    } catch {
      console.error('subscribe rate limit store failed');
    }
  }
  const memory = rateLimited(key, SIGNUP_RATE_LIMIT, SIGNUP_RATE_WINDOW_MS, now);
  if (sharedOk && shared) return true;
  return memory;
}

/**
 * Production uses the site-wide store so a new deploy does not reset the limit.
 * Every other context uses a deploy-scoped store, so a preview cannot fill
 * the live counters. Outside Netlify this returns null and the in-memory
 * limit is used on its own.
 */
export async function openSubscribeRateStore(deployContext?: string): Promise<SubscribeRateStore | null> {
  try {
    const { getDeployStore, getStore } = await import('@netlify/blobs');
    const options = { name: SUBSCRIBE_RATE_STORE, consistency: 'strong' as const };
    if (deployContext === 'production') return getStore(options);
    return getDeployStore(options);
  } catch {
    return null;
  }
}

async function sharedRateLimited(store: SubscribeRateStore, key: string, now: number): Promise<boolean> {
  const raw = await store.get(key, { type: 'json' });
  const recent = readStamps(raw)
    .slice(-50)
    .filter((stamp) => now - stamp < SIGNUP_RATE_WINDOW_MS && now - stamp >= 0);
  if (recent.length >= SIGNUP_RATE_LIMIT) return true;
  recent.push(now);
  await store.setJSON(key, { stamps: recent.slice(-SIGNUP_RATE_LIMIT) });
  return false;
}

function readStamps(value: unknown): number[] {
  if (!value || typeof value !== 'object') return [];
  const stamps = (value as { stamps?: unknown }).stamps;
  if (!Array.isArray(stamps)) return [];
  return stamps.filter((stamp): stamp is number => typeof stamp === 'number' && Number.isFinite(stamp));
}
