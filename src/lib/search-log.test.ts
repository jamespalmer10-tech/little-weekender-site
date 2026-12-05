import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { resetSearchLogRates, searchLogRateHash, tokenMatches } from '../../netlify/functions/_shared/search-log.ts';
import { resetRates } from '../../netlify/functions/_shared/http.ts';
import { handleSearchLog, type SearchLogContext } from '../../netlify/functions/search-log.mts';
import { HUB_SLUGS } from '../data/areas.ts';
import { shouldSkipSearchLog } from '../scripts/search-log.ts';
import {
  SEARCH_LOG_HUBS,
  addUtcDays,
  deleteEventsOlderThan,
  inclusiveDayCount,
  requestOriginAllowed,
  resolveSearchLogRange,
  retentionCutoffDay,
  sanitiseSearchLog,
  type SearchLogStore,
} from './search-log.ts';

const ORIGIN = 'https://littleweekender.co.uk';
const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const locationSearch = {
  event: 'location_search',
  client_ts: '2026-12-05T08:00:00.000Z',
  query: 'holt',
  source: 'homepage',
  matched_hub: 'north-norfolk',
  matched_town: 'Holt',
  result_count: 2,
  zero_results: false,
  near_me: false,
};

function memoryStore(initial: Record<string, unknown> = {}): SearchLogStore & { saved: Map<string, unknown> } {
  const saved = new Map<string, unknown>(Object.entries(initial));
  return {
    saved,
    async setJSON(key, value) {
      saved.set(key, value);
      return { modified: true };
    },
    async get(key) {
      return saved.has(key) ? saved.get(key) : null;
    },
    async list(options = {}) {
      const keys = [...saved.keys()];
      if (options.directories) {
        const directories = new Set<string>();
        const blobs: { key: string }[] = [];
        for (const key of keys) {
          const slash = key.indexOf('/');
          if (slash === -1) blobs.push({ key });
          else directories.add(key.slice(0, slash));
        }
        return { blobs, directories: [...directories] };
      }
      const prefix = options.prefix ?? '';
      return { blobs: keys.filter((key) => key.startsWith(prefix)).map((key) => ({ key })) };
    },
    async delete(key) {
      saved.delete(key);
    },
  };
}

function post(
  store: SearchLogStore,
  body: unknown,
  headers: Record<string, string> = {},
  context: SearchLogContext = { ip: '203.0.113.50', deploy: { context: 'deploy-preview' } },
) {
  return handleSearchLog(
    new Request('https://littleweekender.co.uk/api/search-log', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: ORIGIN,
        'user-agent': BROWSER_UA,
        ...headers,
      },
      body: JSON.stringify(body),
    }),
    context,
    store,
  );
}

describe('search log', { concurrency: 1 }, () => {
beforeEach(() => {
  process.env.SEARCH_LOG_IP_SALT = 'test-salt';
  delete process.env.SEARCH_LOG_READ_TOKEN;
  resetSearchLogRates();
  resetRates();
});

afterEach(() => {
  delete process.env.SEARCH_LOG_IP_SALT;
  delete process.env.SEARCH_LOG_READ_TOKEN;
  resetSearchLogRates();
});

test('the hub allow-list matches the place index and nothing else', () => {
  assert.deepEqual([...SEARCH_LOG_HUBS], [...HUB_SLUGS]);
});

test('sanitise strips coordinates and any extra field', () => {
  const clean = sanitiseSearchLog({
    ...locationSearch,
    lat: 52.9063,
    lng: 1.0883,
    latitude: 52.9063,
    longitude: 1.0883,
    coordinates: { lat: 52.9063, lng: 1.0883 },
    accuracy: 12,
    ip: '203.0.113.5',
    user_agent: BROWSER_UA,
    received_at: '2020-01-01T00:00:00.000Z',
    extra: 'nope',
  });
  assert.equal(clean.ok, true);
  if (!clean.ok) return;
  assert.deepEqual(clean.event, locationSearch);
  const dumped = JSON.stringify(clean.event);
  assert.equal(dumped.includes('52.9063'), false);
  assert.equal(dumped.includes('1.0883'), false);
  assert.equal(dumped.includes('203.0.113.5'), false);
  assert.equal(dumped.includes('lat'), false);
  assert.equal(dumped.includes('lng'), false);
  assert.equal(dumped.includes('received_at'), false);
  assert.equal(dumped.includes('nope'), false);
});

test('sanitise trims query to 100 characters and rejects a coordinate hiding in a field', () => {
  const long = `  ${'norwich '.repeat(30)}`;
  const clean = sanitiseSearchLog({ ...locationSearch, query: long });
  assert.equal(clean.ok, true);
  if (!clean.ok || clean.event.event !== 'location_search') return;
  assert.equal(clean.event.query.length, 100);
  assert.equal(clean.event.query.startsWith('norwich'), true);
  assert.equal(clean.event.query.endsWith(' '), false);

  const coordinate = sanitiseSearchLog({ ...locationSearch, query: '52.906300 1.088300' });
  assert.equal(coordinate.ok, false);
  const town = sanitiseSearchLog({ ...locationSearch, matched_town: 'Holt latitude' });
  assert.equal(town.ok, false);
});

test('sanitise keeps a near-me event and drops search fields and coordinates', () => {
  const clean = sanitiseSearchLog({
    event: 'location_near_me',
    client_ts: 'not-a-time',
    status: 'denied',
    matched_hub: 'none',
    query: 'holt',
    lat: 52.9,
    lng: 1.1,
    source: 'homepage',
  });
  assert.deepEqual(clean, { ok: true, event: { event: 'location_near_me', status: 'denied', matched_hub: 'none' } });
});

test('sanitise rejects a bad event name or a bad property type', () => {
  assert.equal(sanitiseSearchLog({ ...locationSearch, event: 'signup' }).ok, false);
  assert.equal(sanitiseSearchLog({ ...locationSearch, result_count: '2' }).ok, false);
  assert.equal(sanitiseSearchLog({ ...locationSearch, zero_results: 'false' }).ok, false);
  assert.equal(sanitiseSearchLog({ ...locationSearch, source: 'elsewhere' }).ok, false);
  assert.equal(sanitiseSearchLog({ ...locationSearch, matched_hub: 'london' }).ok, false);
  assert.equal(sanitiseSearchLog(['location_search']).ok, false);
});

test('date range defaults to 14 inclusive days and rejects more than 31', () => {
  const range = resolveSearchLogRange(null, null, '2026-12-05');
  assert.equal(range.ok, true);
  if (!range.ok) return;
  assert.equal(range.from, '2026-11-22');
  assert.equal(range.to, '2026-12-05');
  assert.equal(range.days.length, 14);
  assert.equal(range.days[0], '2026-11-22');
  assert.equal(range.days[13], '2026-12-05');
  assert.equal(inclusiveDayCount(range.from, range.to), 14);

  const month = resolveSearchLogRange('2026-01-01', '2026-01-31', '2026-12-05');
  assert.equal(month.ok, true);
  if (month.ok) assert.equal(month.days.length, 31);

  const tooLong = resolveSearchLogRange('2026-01-01', '2026-02-01', '2026-12-05');
  assert.equal(tooLong.ok, false);

  assert.equal(resolveSearchLogRange('2026-12-05', '2026-12-01').ok, false);
  assert.equal(resolveSearchLogRange('2026-12-01', null).ok, false);
  assert.equal(resolveSearchLogRange('2026-13-01', '2026-12-05').ok, false);
  assert.equal(resolveSearchLogRange('2026-02-29', '2026-03-01').ok, false);
  assert.equal(resolveSearchLogRange('2024-02-29', '2024-03-01').ok, true);
});

test('retention keeps the cutoff day and deletes older prefixes', async () => {
  const today = '2026-12-05';
  const cutoff = retentionCutoffDay(today);
  assert.equal(cutoff, addUtcDays(today, -180));
  const older = addUtcDays(cutoff, -1);
  const store = memoryStore({
    [`${older}/old`]: { event: 'location_search' },
    [`${cutoff}/edge`]: { event: 'location_search' },
    [`${today}/new`]: { event: 'location_search' },
  });
  const deleted = await deleteEventsOlderThan(store, today);
  assert.equal(deleted, 1);
  assert.equal(store.saved.has(`${older}/old`), false);
  assert.equal(store.saved.has(`${cutoff}/edge`), true);
  assert.equal(store.saved.has(`${today}/new`), true);
});

test('the read token is compared in constant time and fails closed when unset', () => {
  assert.equal(tokenMatches('', 'anything'), false);
  assert.equal(tokenMatches('expected-token', 'expected-token'), true);
  assert.equal(tokenMatches('expected-token', 'expected-token-x'), false);
  assert.equal(tokenMatches('expected-token', 'other-token'), false);
  const hash = searchLogRateHash('203.0.113.9', 'test-salt', '2026-12-05');
  assert.equal(hash.length, 64);
  assert.equal(hash.includes('203.0.113.9'), false);
  assert.equal(hash.includes('test-salt'), false);
  assert.notEqual(hash, searchLogRateHash('203.0.113.10', 'test-salt', '2026-12-05'));
  assert.notEqual(hash, searchLogRateHash('203.0.113.9', 'test-salt', '2026-12-06'));
});

test('GET without a matching token is 401 and sends no CORS or cache headers', async () => {
  const url = 'https://littleweekender.co.uk/api/search-log';
  const missing = await handleSearchLog(new Request(url));
  assert.equal(missing.status, 401);
  assert.equal(missing.headers.get('cache-control'), 'no-store');
  assert.equal(missing.headers.has('access-control-allow-origin'), false);
  const missingBody = await missing.text();
  assert.equal(missingBody.includes('SEARCH_LOG_READ_TOKEN'), false);

  process.env.SEARCH_LOG_READ_TOKEN = 'expected-token';
  const wrong = await handleSearchLog(new Request(url, { headers: { authorization: 'Bearer wrong-token' } }));
  assert.equal(wrong.status, 401);
  const wrongBody = await wrong.text();
  assert.equal(wrongBody.includes('expected-token'), false);
  assert.equal(wrongBody.includes('wrong-token'), false);
  assert.equal(wrong.headers.has('access-control-allow-origin'), false);

  const store = memoryStore({
    '2026-12-05/2026-12-05T09:00:00.000Z-bbbbbbbbbbbbbbbb': {
      ...locationSearch,
      received_at: '2026-12-05T09:00:00.000Z',
      lat: 52.9063,
    },
    '2026-12-04/2026-12-04T09:00:00.000Z-aaaaaaaaaaaaaaaa': {
      ...locationSearch,
      query: 'cromer',
      received_at: '2026-12-04T09:00:00.000Z',
    },
  });
  const ok = await handleSearchLog(
    new Request(`${url}?from=2026-12-04&to=2026-12-05`, { headers: { authorization: 'Bearer expected-token' } }),
    { deploy: { context: 'production' } },
    store,
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('cache-control'), 'no-store');
  assert.equal(ok.headers.has('access-control-allow-origin'), false);
  const body = (await ok.json()) as { from: string; to: string; count: number; events: Array<{ query: string; received_at: string }> };
  assert.equal(body.from, '2026-12-04');
  assert.equal(body.to, '2026-12-05');
  assert.equal(body.count, 2);
  assert.deepEqual(
    body.events.map((event) => event.received_at),
    ['2026-12-04T09:00:00.000Z', '2026-12-05T09:00:00.000Z'],
  );
  assert.equal(JSON.stringify(body).includes('52.9063'), false);
  assert.equal(JSON.stringify(body).includes('"lat"'), false);
});

test('POST stores one allow-listed blob per event and returns 204', async () => {
  const store = memoryStore();
  const res = await post(store, {
    ...locationSearch,
    lat: 52.9063,
    lng: 1.0883,
    ip: '203.0.113.50',
  });
  assert.equal(res.status, 204);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal(res.headers.has('access-control-allow-origin'), false);
  assert.equal(store.saved.size, 1);
  const [key, value] = [...store.saved.entries()][0] ?? [];
  assert.match(key ?? '', /^\d{4}-\d{2}-\d{2}\/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z-[0-9a-f]{16}$/);
  const dumped = JSON.stringify(value);
  assert.equal(dumped.includes('52.9063'), false);
  assert.equal(dumped.includes('203.0.113.50'), false);
  assert.equal(dumped.includes('test-salt'), false);
  const stored = value as { query: string; received_at: string; event: string };
  assert.equal(stored.event, 'location_search');
  assert.equal(stored.query, 'holt');
  assert.equal(typeof stored.received_at, 'string');

  const second = await post(store, { ...locationSearch, query: 'cromer', matched_town: 'Cromer' });
  assert.equal(second.status, 204);
  assert.equal(store.saved.size, 2);
});

test('POST refuses another origin, a bot, and the 61st event in an hour', async () => {
  const store = memoryStore();
  const foreign = await post(store, locationSearch, { origin: 'https://example.com' });
  assert.equal(foreign.status, 403);
  assert.equal(store.saved.size, 0);

  const preview = await post(store, locationSearch, {
    origin: 'https://deploy-preview-12--littleweekender.netlify.app',
  });
  assert.equal(preview.status, 204);

  const branch = requestOriginAllowed(null, 'https://main--littleweekender.netlify.app/');
  assert.equal(branch, true);
  assert.equal(requestOriginAllowed(null, null), false);
  assert.equal(requestOriginAllowed('https://littleweekender.netlify.app.evil.com', null), false);
  assert.equal(requestOriginAllowed('http://littleweekender.co.uk', null), false);
  assert.equal(requestOriginAllowed('https://notlittleweekender.co.uk', null), false);

  const botStore = memoryStore();
  const bot = await post(botStore, locationSearch, { 'user-agent': 'curl/8.5.0' });
  assert.equal(bot.status, 204);
  assert.equal(botStore.saved.size, 0);
  const headlessStore = memoryStore();
  const headless = await post(headlessStore, locationSearch, {
    'user-agent': 'Mozilla/5.0 HeadlessChrome/131.0.0.0',
  });
  assert.equal(headless.status, 204);
  assert.equal(headlessStore.saved.size, 0);

  const limited = memoryStore();
  let last = 204;
  for (let i = 0; i < 61; i += 1) {
    const res = await post(limited, locationSearch, {}, { ip: '203.0.113.77', deploy: { context: 'deploy-preview' } });
    last = res.status;
  }
  assert.equal(last, 429);
  assert.equal(limited.saved.size, 60);
  const dumped = JSON.stringify([...limited.saved.values()]);
  assert.equal(dumped.includes('203.0.113.77'), false);
});

test('automated browsers are skipped and the CSP still allows a same-origin POST', () => {
  assert.equal(shouldSkipSearchLog(true), true);
  assert.equal(shouldSkipSearchLog(false), false);
  assert.equal(shouldSkipSearchLog(undefined), false);
  const toml = readFileSync(new URL('../../netlify.toml', import.meta.url), 'utf8');
  assert.match(toml, /connect-src 'self'/);
  assert.match(toml, /Permissions-Policy = "camera=\(\), microphone=\(\), geolocation=\(self\)"/);
});
});
