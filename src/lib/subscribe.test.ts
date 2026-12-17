import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { resetBrevoRuntime } from '../../netlify/functions/_shared/brevo.ts';
import { resetRates } from '../../netlify/functions/_shared/http.ts';
import {
  SIGNUP_RATE_LIMIT,
  subscribeRateKey,
  type SubscribeRateStore,
} from '../../netlify/functions/_shared/subscribe-rate.ts';
import subscribe from '../../netlify/functions/subscribe.ts';
import webhook from '../../netlify/functions/referral-webhook.ts';
import { SIGNUP_EMAIL, SIGNUP_NAME, SIGNUP_ORIGIN, SIGNUP_REFRESH, SIGNUP_TOO_FAST } from './subscribe-guard.ts';

interface Stored {
  email: string;
  createdAt: string;
  listIds: number[];
  attributes: Record<string, unknown>;
}

const ENV_KEYS = ['BREVO_API_KEY', 'BREVO_LIST_ID', 'SUBSCRIBE_IP_SALT'] as const;

let restoreEnv: () => void = () => {};
let restoreFetch: () => void = () => {};
let store = new Map<string, Stored>();
let brevoPosts = 0;

beforeEach(() => {
  const previous: Record<string, string | undefined> = {};
  for (const key of ENV_KEYS) previous[key] = process.env[key];
  restoreEnv = () => {
    for (const key of ENV_KEYS) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  };
  for (const key of ENV_KEYS) delete process.env[key];
  process.env.BREVO_API_KEY = 'test-key';
  process.env.BREVO_LIST_ID = '2';
  process.env.SUBSCRIBE_IP_SALT = 'test-salt';
  store = new Map();
  brevoPosts = 0;
  restoreFetch = installBrevo(store, () => {
    brevoPosts += 1;
  });
  resetBrevoRuntime();
  resetRates();
});

afterEach(() => {
  restoreFetch();
  restoreEnv();
  resetBrevoRuntime();
  resetRates();
});

test('a legitimate signup calls Brevo and returns a code', async () => {
  const res = await post({ body: { EMAIL: 'Parent@iCloud.com', FIRSTNAME: 'Siân' } });
  assert.equal(res.status, 200);
  const body = (await res.json()) as { ok?: boolean; code?: string };
  assert.equal(body.ok, true);
  assert.match(body.code ?? '', /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/);
  assert.equal(store.get('parent@icloud.com')?.attributes.FIRSTNAME, 'Siân');
  assert.equal(store.get('parent@icloud.com')?.listIds.includes(2), true);
  assert.ok(brevoPosts > 0);
});

test('the browser form post calls Brevo', async () => {
  const res = await subscribe(
    new Request('https://littleweekender.co.uk/.netlify/functions/subscribe', {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        accept: 'application/json',
        origin: 'https://www.littleweekender.co.uk',
      },
      body: new URLSearchParams({
        EMAIL: 'parent@gmail.com',
        FIRSTNAME: 'Sam',
        consent: 'yes',
        loaded_at: String(Date.now() - 5_000),
        website: '',
      }),
    }),
    { ip: '203.0.113.15' },
    null,
  );
  assert.equal(res.status, 200);
  const body = (await res.json()) as { ok?: boolean; code?: string };
  assert.equal(body.ok, true);
  assert.match(body.code ?? '', /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/);
  assert.ok(brevoPosts > 0);
});

test('a filled honeypot looks successful and does not call Brevo', async () => {
  for (const field of ['website', 'company', 'email_address_check']) {
    brevoPosts = 0;
    store.clear();
    const res = await post({
      body: { EMAIL: 'bot@example.com', [field]: 'http://spam.test' },
      ip: `203.0.113.${field.length}`,
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as { ok?: boolean; code?: string };
    assert.equal(body.ok, true);
    assert.equal(body.code, undefined);
    assert.equal(store.has('bot@example.com'), false);
    assert.equal(brevoPosts, 0);
  }
});

test('a too-fast or missing timing field is blocked without calling Brevo', async () => {
  const fast = await post({ body: { loaded_at: String(Date.now()) }, ip: '203.0.113.30' });
  assert.equal(fast.status, 400);
  assert.equal(((await fast.json()) as { error?: string }).error, SIGNUP_TOO_FAST);
  assert.equal(brevoPosts, 0);

  const missing = await post({ omit: ['loaded_at'], ip: '203.0.113.31' });
  assert.equal(missing.status, 400);
  assert.equal(((await missing.json()) as { error?: string }).error, SIGNUP_REFRESH);
  assert.equal(store.size, 0);
  assert.equal(brevoPosts, 0);
});

test('a disallowed or missing origin is blocked without calling Brevo', async () => {
  const missing = await post({ omitHeaders: ['origin'], ip: '203.0.113.32' });
  assert.equal(missing.status, 403);
  assert.equal(((await missing.json()) as { error?: string }).error, SIGNUP_ORIGIN);

  const cross = await post({
    headers: { origin: 'https://evil.example', referer: 'https://littleweekender.co.uk/subscribe/' },
    ip: '203.0.113.33',
  });
  assert.equal(cross.status, 403);

  const preview = await post({
    headers: { origin: 'https://deploy-preview-12--littleweekender.netlify.app' },
    ip: '203.0.113.34',
  });
  assert.equal(preview.status, 200);

  const local = await post({
    headers: { origin: 'http://localhost:4321' },
    body: { EMAIL: 'local@gmail.com' },
    ip: '203.0.113.35',
  });
  assert.equal(local.status, 200);
  assert.equal(store.has('parent@gmail.com'), true);
  assert.equal(store.has('local@gmail.com'), true);
  assert.equal(store.has('bot@evil.example'), false);
});

test('a rate-limited IP is blocked without calling Brevo', async () => {
  const ip = '203.0.113.77';
  const key = subscribeRateKey(ip);
  const rateStore = memoryRate({
    [key]: { stamps: Array.from({ length: SIGNUP_RATE_LIMIT }, () => Date.now() - 1_000) },
  });
  const before = brevoPosts;
  const res = await post({ ip, rateStore, body: { EMAIL: 'limited@gmail.com' } });
  assert.equal(res.status, 429);
  assert.equal(store.has('limited@gmail.com'), false);
  assert.equal(brevoPosts, before);
});

test('a Blobs error fails open and the in-memory limit still applies', async () => {
  const broken: SubscribeRateStore = {
    async get() {
      throw new Error('blobs down');
    },
    async setJSON() {
      throw new Error('blobs down');
    },
  };
  const ip = '203.0.113.90';
  const first = await post({ ip, rateStore: broken, body: { EMAIL: 'parent@outlook.com' } });
  assert.equal(first.status, 200);
  assert.equal(store.has('parent@outlook.com'), true);

  for (let i = 1; i < SIGNUP_RATE_LIMIT; i += 1) {
    const res = await post({ ip, rateStore: broken, body: { EMAIL: `again${i}@outlook.com` } });
    assert.equal(res.status, 200);
  }
  const blocked = await post({ ip, rateStore: broken, body: { EMAIL: 'stopped@outlook.com' } });
  assert.equal(blocked.status, 429);
  assert.equal(store.has('stopped@outlook.com'), false);
});

test('an invalid or malicious payload is blocked without calling Brevo', async () => {
  const badEmail = await post({ body: { EMAIL: 'not-an-email' }, ip: '203.0.113.41' });
  assert.equal(badEmail.status, 400);
  assert.equal(((await badEmail.json()) as { error?: string }).error, SIGNUP_EMAIL);

  const urlName = await post({
    body: { EMAIL: 'parent@yahoo.co.uk', FIRSTNAME: 'http://spam.test/offer' },
    ip: '203.0.113.42',
  });
  assert.equal(urlName.status, 400);
  assert.equal(((await urlName.json()) as { error?: string }).error, SIGNUP_NAME);

  const htmlName = await post({
    body: { EMAIL: 'parent@yahoo.com', FIRSTNAME: '<b>Sam</b>' },
    ip: '203.0.113.43',
  });
  assert.equal(htmlName.status, 400);

  assert.equal(store.size, 0);
  assert.equal(brevoPosts, 0);
});

test('the webhook subscribe door uses the same origin check and does not affect Brevo events', async () => {
  const blocked = await webhook(
    new Request('https://littleweekender.co.uk/.netlify/functions/referral-webhook', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        EMAIL: 'bot@example.com',
        consent: 'yes',
        loaded_at: String(Date.now() - 5_000),
      }),
    }),
  );
  assert.equal(blocked.status, 403);
  assert.equal(store.has('bot@example.com'), false);
  assert.equal(brevoPosts, 0);

  const event = await webhook(
    new Request('https://littleweekender.co.uk/.netlify/functions/referral-webhook', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ event: 'unsubscribed', email: 'friend@example.com' }),
    }),
  );
  assert.equal(event.status, 200);
  const eventBody = (await event.json()) as { reason?: string };
  assert.equal(eventBody.reason, 'ignored');
  assert.equal(brevoPosts, 0);
});

function post(options: {
  body?: Record<string, unknown>;
  headers?: Record<string, string>;
  omit?: string[];
  omitHeaders?: string[];
  ip?: string;
  rateStore?: SubscribeRateStore | null;
} = {}): Promise<Response> {
  const body: Record<string, unknown> = {
    EMAIL: 'parent@gmail.com',
    FIRSTNAME: 'Sam',
    consent: 'yes',
    loaded_at: String(Date.now() - 5_000),
    ...options.body,
  };
  for (const key of options.omit ?? []) delete body[key];
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    accept: 'application/json',
    origin: 'https://littleweekender.co.uk',
    ...options.headers,
  };
  for (const key of options.omitHeaders ?? []) delete headers[key];
  return subscribe(
    new Request('https://littleweekender.co.uk/.netlify/functions/subscribe', {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    }),
    { ip: options.ip ?? '203.0.113.10' },
    options.rateStore === undefined ? null : options.rateStore,
  );
}

function memoryRate(initial: Record<string, unknown> = {}): SubscribeRateStore & { saved: Map<string, unknown> } {
  const saved = new Map<string, unknown>(Object.entries(initial));
  return {
    saved,
    async get(key) {
      return saved.has(key) ? saved.get(key) : null;
    },
    async setJSON(key, value) {
      saved.set(key, value);
    },
  };
}

function installBrevo(db: Map<string, Stored>, onCall: () => void): () => void {
  const previous = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const href = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(href);
    if (url.origin !== 'https://api.brevo.com') throw new Error(`unexpected fetch ${href}`);
    onCall();
    const method = (init?.method ?? 'GET').toUpperCase();
    const headers = new Headers(init?.headers);
    if (headers.get('api-key') !== 'test-key') {
      return new Response(JSON.stringify({ message: 'unauthorized' }), { status: 401 });
    }
    const path = decodeURIComponent(url.pathname.slice('/v3'.length));
    const body = typeof init?.body === 'string' && init.body ? (JSON.parse(init.body) as Record<string, unknown>) : {};

    if (method === 'GET' && path === '/contacts') {
      return json({ contacts: [], count: 0 });
    }

    if (path.startsWith('/contacts/') && method === 'GET') {
      const email = path.slice('/contacts/'.length).toLowerCase();
      const current = db.get(email);
      if (!current) return new Response(JSON.stringify({ code: 'document_not_found' }), { status: 404 });
      return json(current);
    }

    if (method === 'POST' && path === '/contacts') {
      const email = String(body.email ?? '').toLowerCase();
      if (!email || db.has(email)) {
        return new Response(JSON.stringify({ code: 'duplicate_parameter', message: 'duplicate' }), { status: 400 });
      }
      const listIds = Array.isArray(body.listIds) ? body.listIds.map((id) => Number(id)) : [];
      db.set(email, {
        email,
        createdAt: new Date().toISOString(),
        listIds,
        attributes: { ...((body.attributes ?? {}) as Record<string, unknown>) },
      });
      return json({ id: db.size }, 201);
    }

    if (path.startsWith('/contacts/') && method === 'PUT') {
      const email = path.slice('/contacts/'.length).toLowerCase();
      const current = db.get(email);
      if (!current) return new Response(JSON.stringify({ code: 'document_not_found' }), { status: 404 });
      const attributes = (body.attributes ?? {}) as Record<string, unknown>;
      current.attributes = { ...current.attributes, ...attributes };
      return new Response(null, { status: 204 });
    }

    return new Response(JSON.stringify({ message: `unhandled ${method} ${path}` }), { status: 500 });
  }) as typeof fetch;
  return () => {
    globalThis.fetch = previous;
  };
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}
