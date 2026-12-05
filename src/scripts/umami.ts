import { recordSearchLog } from './search-log';

interface UmamiTracker {
  track: (name: string, data?: Record<string, string | number | boolean>) => void;
}

/** Cookieless custom events. No-op when the Umami script is absent. */
export function trackUmami(
  name: 'location_search' | 'location_near_me',
  data: object | null | undefined,
): void {
  if (!data) return;
  try {
    recordSearchLog(name, data);
  } catch {
    // The first-party log must not affect Umami or the page.
  }
  const umami = (window as Window & { umami?: UmamiTracker }).umami;
  if (!umami || typeof umami.track !== 'function') return;
  umami.track(name, data as Record<string, string | number | boolean>);
}
