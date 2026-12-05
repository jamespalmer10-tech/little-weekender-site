import { sanitiseSearchLog, type SearchLogBody } from '../lib/search-log.ts';

/**
 * The rest of the site does not read Do Not Track or Global Privacy Control,
 * so this log skips automated browsers only (`navigator.webdriver`).
 */
export function shouldSkipSearchLog(webdriver: boolean | undefined): boolean {
  return webdriver === true;
}

/** Best-effort POST. Never throws and never blocks the caller. */
export function recordSearchLog(name: SearchLogBody['event'], data: object): void {
  try {
    if (typeof navigator !== 'undefined' && shouldSkipSearchLog(navigator.webdriver)) return;
    const clean = sanitiseSearchLog({
      ...(data as Record<string, unknown>),
      event: name,
      client_ts: new Date().toISOString(),
    });
    if (!clean.ok) return;
    postSearchLog(JSON.stringify(clean.event));
  } catch {
    // A failed log must not break search or Umami.
  }
}

function postSearchLog(body: string): void {
  const url = '/api/search-log';
  try {
    if (typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([body], { type: 'application/json' });
      if (navigator.sendBeacon(url, blob)) return;
    }
  } catch {
    // sendBeacon can throw; fall through to fetch.
  }
  try {
    void fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
      keepalive: true,
      credentials: 'same-origin',
    }).catch(() => undefined);
  } catch {
    // Never throw.
  }
}
