/**
 * Allow-list for the first-party location search log.
 *
 * The same checks run in the browser and in the Netlify Function. Anything
 * that is not on the list — coordinates, IPs, user agents, extra fields — is
 * dropped. The function adds received_at itself and does not trust a client
 * clock for that field.
 */

/**
 * Keep this in step with `HUB_SLUGS` in `src/data/areas.ts`.
 * The place index stays out of this module so coordinates are not bundled into the log.
 */
export const SEARCH_LOG_HUBS = [
  'norwich',
  'north-norfolk',
  'broads',
  'great-yarmouth-east-coast',
  'west-norfolk',
  'breckland',
  'south-norfolk',
] as const;

export const SEARCH_LOG_EVENTS = ['location_search', 'location_near_me'] as const;
export const SEARCH_LOG_SOURCES = ['homepage', 'events', 'areas'] as const;
export const NEAR_ME_STATUSES = ['granted', 'denied', 'unavailable', 'timeout'] as const;

export const QUERY_MAX = 100;
export const TOWN_MAX = 80;
export const CLIENT_TS_MAX = 40;
export const MAX_RANGE_DAYS = 31;
export const DEFAULT_RANGE_DAYS = 14;
export const RETENTION_DAYS = 180;
export const SEARCH_LOG_STORE = 'search-log';

const HUBS = new Set<string>([...SEARCH_LOG_HUBS, 'none']);
const SOURCES = new Set<string>(SEARCH_LOG_SOURCES);
const STATUSES = new Set<string>(NEAR_ME_STATUSES);
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const CLIENT_TS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;
const COORDINATE = /-?\d{1,3}\.\d{3,}/;
const COORDINATE_WORD = /latitude|longitude/i;

const EXACT_HOSTS = new Set([
  'littleweekender.co.uk',
  'www.littleweekender.co.uk',
  'littleweekender.netlify.app',
]);

/** Deploy previews and branch deploys: `<name>--littleweekender.netlify.app`. */
const SITE_NETLIFY_HOST = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?--littleweekender\.netlify\.app$/;

const BOT_UA =
  /bot|crawl|spider|slurp|headless|phantom|selenium|puppeteer|playwright|wget|\bcurl\b|python-requests|go-http-client|scrapy|ahrefs|semrush|mj12bot|dotbot|bytespider|gptbot|claudebot|amazonbot|petalbot|yandex|baiduspider|duckduckbot|googlebot|bingbot|applebot|facebookexternalhit|embedly|slackbot|discordbot|telegrambot|whatsapp|lighthouse|pagespeed|pingdom|uptimerobot|screaming frog/i;

export interface LocationSearchLog {
  event: 'location_search';
  client_ts?: string;
  query: string;
  source: (typeof SEARCH_LOG_SOURCES)[number];
  matched_hub: string;
  matched_town: string;
  result_count: number;
  zero_results: boolean;
  near_me: boolean;
}

export interface LocationNearMeLog {
  event: 'location_near_me';
  client_ts?: string;
  status: (typeof NEAR_ME_STATUSES)[number];
  matched_hub: string;
  result_count?: number;
}

export type SearchLogBody = LocationSearchLog | LocationNearMeLog;

export interface StoredSearchLog extends LocationSearchLog {
  received_at: string;
}

export interface StoredNearMeLog extends LocationNearMeLog {
  received_at: string;
}

export type StoredSearchEvent = StoredSearchLog | StoredNearMeLog;

export type SanitiseResult = { ok: true; event: SearchLogBody } | { ok: false; error: string };

export interface SearchLogBlob {
  key: string;
}

export interface SearchLogListResult {
  blobs?: SearchLogBlob[];
  directories?: string[];
}

export interface SearchLogStore {
  setJSON(key: string, value: unknown): Promise<unknown>;
  get(key: string, options: { type: 'json' }): Promise<unknown>;
  list(options?: { prefix?: string; directories?: boolean }): Promise<SearchLogListResult>;
  delete(key: string): Promise<void>;
}

export function isBotUserAgent(userAgent: string | null | undefined): boolean {
  if (!userAgent) return false;
  return BOT_UA.test(userAgent);
}

export function isAllowedSearchLogHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/\.$/, '');
  if (EXACT_HOSTS.has(host)) return true;
  return SITE_NETLIFY_HOST.test(host);
}

/** HTTPS Origin, or Referer when Origin is missing. Both absent is not same-origin. */
export function requestOriginAllowed(origin: string | null, referer: string | null): boolean {
  const raw = (origin ?? '').trim() || (referer ?? '').trim();
  if (!raw) return false;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:') return false;
    return isAllowedSearchLogHost(url.hostname);
  } catch {
    return false;
  }
}

export function sanitiseSearchLog(input: unknown): SanitiseResult {
  if (!isRecord(input)) return { ok: false, error: 'Send a JSON object.' };
  const clientTs = cleanClientTs(input.client_ts);
  if (input.event === 'location_search') return sanitiseLocationSearch(input, clientTs);
  if (input.event === 'location_near_me') return sanitiseNearMe(input, clientTs);
  return { ok: false, error: 'Unknown event.' };
}

export function withReceivedAt(event: SearchLogBody, receivedAt: string): StoredSearchEvent {
  if (event.event === 'location_search') return { ...event, received_at: receivedAt };
  return { ...event, received_at: receivedAt };
}

export function asStoredSearchEvent(value: unknown): StoredSearchEvent | null {
  if (!isRecord(value) || typeof value.received_at !== 'string' || !isUtcTimestamp(value.received_at)) return null;
  const clean = sanitiseSearchLog(value);
  if (!clean.ok) return null;
  return withReceivedAt(clean.event, value.received_at);
}

export function eventBlobKey(receivedAt: string, randomHex: string): string {
  const day = receivedAt.slice(0, 10);
  return `${day}/${receivedAt}-${randomHex}`;
}

export function utcDay(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function parseIsoDay(value: string): string | null {
  const match = DAY.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return value;
}

export function addUtcDays(day: string, days: number): string {
  const parsed = parseIsoDay(day);
  if (!parsed) throw new Error('Invalid day.');
  const [year, month, date] = parsed.split('-').map(Number);
  const utc = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, date ?? 1));
  utc.setUTCDate(utc.getUTCDate() + days);
  return utc.toISOString().slice(0, 10);
}

export function eachUtcDay(from: string, to: string): string[] {
  const days: string[] = [];
  let cursor = from;
  while (cursor <= to && days.length <= MAX_RANGE_DAYS) {
    days.push(cursor);
    cursor = addUtcDays(cursor, 1);
  }
  return days;
}

export function inclusiveDayCount(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00.000Z`);
  const end = Date.parse(`${to}T00:00:00.000Z`);
  return Math.round((end - start) / 86_400_000) + 1;
}

export type DateRangeResult =
  | { ok: true; from: string; to: string; days: string[] }
  | { ok: false; error: string };

export function resolveSearchLogRange(
  fromRaw: string | null,
  toRaw: string | null,
  today = utcDay(),
): DateRangeResult {
  const hasFrom = Boolean(fromRaw);
  const hasTo = Boolean(toRaw);
  let from: string;
  let to: string;
  if (!hasFrom && !hasTo) {
    to = today;
    from = addUtcDays(today, -(DEFAULT_RANGE_DAYS - 1));
  } else if (hasFrom && hasTo) {
    const parsedFrom = parseIsoDay(fromRaw ?? '');
    const parsedTo = parseIsoDay(toRaw ?? '');
    if (!parsedFrom || !parsedTo) return { ok: false, error: 'Use YYYY-MM-DD for from and to.' };
    from = parsedFrom;
    to = parsedTo;
  } else {
    return { ok: false, error: 'Pass both from and to, or neither.' };
  }
  if (from > to) return { ok: false, error: 'from is after to.' };
  const count = inclusiveDayCount(from, to);
  if (count > MAX_RANGE_DAYS) return { ok: false, error: 'Date range is limited to 31 days.' };
  return { ok: true, from, to, days: eachUtcDay(from, to) };
}

/** Oldest day that is still kept. A blob dated before this is older than `days`. */
export function retentionCutoffDay(today: string, days = RETENTION_DAYS): string {
  return addUtcDays(today, -days);
}

export async function deleteEventsOlderThan(
  store: SearchLogStore,
  today: string,
  retentionDays = RETENTION_DAYS,
): Promise<number> {
  const cutoff = retentionCutoffDay(today, retentionDays);
  const listed = await store.list({ directories: true });
  const dirs = new Set<string>(listed.directories ?? []);
  for (const blob of listed.blobs ?? []) {
    const day = blob.key.split('/')[0] ?? '';
    if (parseIsoDay(day)) dirs.add(day);
  }

  let deleted = 0;
  for (const dir of dirs) {
    if (!parseIsoDay(dir) || dir >= cutoff) continue;
    const prefix = `${dir}/`;
    const page = await store.list({ prefix });
    for (const blob of page.blobs ?? []) {
      if (!blob.key.startsWith(prefix)) continue;
      await store.delete(blob.key);
      deleted += 1;
    }
  }
  return deleted;
}

export async function readStoredEvents(store: SearchLogStore, days: readonly string[]): Promise<StoredSearchEvent[]> {
  const events: StoredSearchEvent[] = [];
  for (const day of days) {
    const prefix = `${day}/`;
    const listed = await store.list({ prefix });
    for (const blob of listed.blobs ?? []) {
      if (!blob.key.startsWith(prefix)) continue;
      const value = await store.get(blob.key, { type: 'json' });
      const event = asStoredSearchEvent(value);
      if (event) events.push(event);
    }
  }
  events.sort((a, b) => (a.received_at < b.received_at ? -1 : a.received_at > b.received_at ? 1 : 0));
  return events;
}

function sanitiseLocationSearch(body: Record<string, unknown>, clientTs: string | undefined): SanitiseResult {
  const query = cleanQuery(body.query);
  const source = typeof body.source === 'string' && SOURCES.has(body.source) ? body.source : null;
  const matchedHub = cleanHub(body.matched_hub);
  const matchedTown = cleanTown(body.matched_town);
  const resultCount = cleanCount(body.result_count);
  const zeroResults = cleanBool(body.zero_results);
  const nearMe = cleanBool(body.near_me);
  if (
    query === null ||
    source === null ||
    matchedHub === null ||
    matchedTown === null ||
    resultCount === null ||
    zeroResults === null ||
    nearMe === null
  ) {
    return { ok: false, error: 'Invalid event.' };
  }
  if (looksLikeCoordinate(query) || looksLikeCoordinate(matchedTown)) {
    return { ok: false, error: 'Invalid event.' };
  }
  const event: LocationSearchLog = {
    event: 'location_search',
    query,
    source: source as LocationSearchLog['source'],
    matched_hub: matchedHub,
    matched_town: matchedTown,
    result_count: resultCount,
    zero_results: zeroResults,
    near_me: nearMe,
  };
  if (clientTs) event.client_ts = clientTs;
  return { ok: true, event };
}

function sanitiseNearMe(body: Record<string, unknown>, clientTs: string | undefined): SanitiseResult {
  const status = typeof body.status === 'string' && STATUSES.has(body.status) ? body.status : null;
  const matchedHub = cleanHub(body.matched_hub);
  if (!status || !matchedHub) return { ok: false, error: 'Invalid event.' };
  const event: LocationNearMeLog = {
    event: 'location_near_me',
    status: status as LocationNearMeLog['status'],
    matched_hub: matchedHub,
  };
  if (body.result_count !== undefined) {
    const resultCount = cleanCount(body.result_count);
    if (resultCount === null) return { ok: false, error: 'Invalid event.' };
    event.result_count = resultCount;
  }
  if (clientTs) event.client_ts = clientTs;
  return { ok: true, event };
}

function cleanQuery(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  return value.replace(/\u0000/g, '').replace(/[\r\n]+/g, ' ').trim().slice(0, QUERY_MAX);
}

function cleanTown(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = value.replace(/\u0000/g, '').replace(/[\r\n]+/g, ' ').trim().slice(0, TOWN_MAX);
  return cleaned || null;
}

function cleanHub(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = value.trim();
  return HUBS.has(cleaned) ? cleaned : null;
}

function cleanCount(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 10_000) return null;
  return value;
}

function cleanBool(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null;
}

function cleanClientTs(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (trimmed.length > CLIENT_TS_MAX || !CLIENT_TS.test(trimmed)) return undefined;
  const parsed = Date.parse(trimmed);
  if (!Number.isFinite(parsed)) return undefined;
  return trimmed;
}

function looksLikeCoordinate(value: string): boolean {
  return COORDINATE.test(value) || COORDINATE_WORD.test(value);
}

function isUtcTimestamp(value: string): boolean {
  return CLIENT_TS.test(value) && value.endsWith('Z') && Number.isFinite(Date.parse(value));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}
