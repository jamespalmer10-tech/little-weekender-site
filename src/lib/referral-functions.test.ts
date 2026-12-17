import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { resetBrevoRuntime } from '../../netlify/functions/_shared/brevo.ts';
import { resetRates } from '../../netlify/functions/_shared/http.ts';
import leaderboard, { clearLeaderboardCache } from '../../netlify/functions/referral-leaderboard.ts';
import status from '../../netlify/functions/referral-status.ts';
import subscribe, { subscribeRateKey } from '../../netlify/functions/subscribe.ts';
import { SIGNUP_RATE_LIMIT } from '../../netlify/functions/_shared/subscribe-rate.ts';
import webhook from '../../netlify/functions/referral-webhook.ts';
import { isValidReferralCode } from './referral.ts';

interface Stored {
  email: string;
  createdAt: string;
  listIds: number[];
  attributes: Record<string, unknown>;
}

const ENV_KEYS = [
  'BREVO_API_KEY',
  'BREVO_LIST_ID',
  'BREVO_WEBHOOK_SECRET',
  'BREVO_WEBHOOK_ALLOW_QUERY_SECRET',
  'BREVO_DOUBLE_OPT_IN',
  'BREVO_DOI_TEMPLATE_ID',
  'LEADERBOARD_MIN_COUNT',
  'SUBSCRIBE_IP_SALT',
] as const;

let restoreEnv: () => void = () => {};
let restoreFetch: () => void = () => {};
let store = new Map<string, Stored>();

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
  store = new Map();
  restoreFetch = installBrevo(store);
  resetBrevoRuntime();
  resetRates();
  clearLeaderboardCache();
});

afterEach(() => {
  restoreFetch();
  restoreEnv();
  resetBrevoRuntime();
  resetRates();
  clearLeaderboardCache();
});

test('functions without an API key return a demo response', async () => {
  delete process.env.BREVO_API_KEY;
  const statusRes = await status(new Request('https://littleweekender.co.uk/.netlify/functions/referral-status?code=ABCD2345'));
  assert.equal(statusRes.status, 503);
  const statusBody = (await statusRes.json()) as { demo?: boolean };
  assert.equal(statusBody.demo, true);

  const boardRes = await leaderboard(new Request('https://littleweekender.co.uk/.netlify/functions/referral-leaderboard'));
  assert.equal(boardRes.status, 503);
  const boardBody = (await boardRes.json()) as { demo?: boolean; referrers?: unknown[] };
  assert.equal(boardBody.demo, true);
  assert.deepEqual(boardBody.referrers, []);
});

test('a confirmed signup credits the referrer once and never returns an email', async () => {
  seed('owner@example.com', { FIRSTNAME: 'Olivia', REFERRAL_CODE: 'ABCD2345', REFERRAL_COUNT: 0 });
  seed('friend@example.com', { FIRSTNAME: 'Sam', REFERRED_BY: 'ABCD2345' });

  const first = await postWebhook({ event: 'list_addition', email: 'friend@example.com', list_id: [2] });
  assert.equal(first.status, 200);
  const firstBody = (await first.json()) as { credited?: boolean };
  assert.equal(firstBody.credited, true);
  assert.equal(store.get('owner@example.com')?.attributes.REFERRAL_COUNT, 1);
  assert.equal(store.get('friend@example.com')?.attributes.REFERRAL_CREDITED, true);
  const code = String(store.get('friend@example.com')?.attributes.REFERRAL_CODE);
  assert.equal(isValidReferralCode(code), true);

  const second = await postWebhook({ event: 'contact_updated', email: 'friend@example.com' });
  assert.equal(second.status, 200);
  const secondBody = (await second.json()) as { credited?: boolean; reason?: string };
  assert.equal(secondBody.credited, false);
  assert.equal(secondBody.reason, 'already-processed');
  assert.equal(store.get('owner@example.com')?.attributes.REFERRAL_COUNT, 1);

  const lookup = await status(new Request(`https://littleweekender.co.uk/.netlify/functions/referral-status?code=${code}`));
  assert.equal(lookup.status, 200);
  const body = (await lookup.json()) as Record<string, unknown>;
  assert.equal(body.firstName, 'Sam');
  assert.equal(body.count, 0);
  assert.equal(body.referralUrl, `https://littleweekender.co.uk/subscribe/?ref=${code}`);
  const ownerLookup = await status(new Request('https://littleweekender.co.uk/.netlify/functions/referral-status?code=ABCD2345'));
  const ownerBody = (await ownerLookup.json()) as { count?: number; firstName?: string };
  assert.equal(ownerBody.count, 1);
  assert.equal(ownerBody.firstName, 'Olivia');
  assert.equal(Object.hasOwn(body, 'email'), false);
  assert.equal(JSON.stringify(body).includes('friend@example.com'), false);
  assert.equal(JSON.stringify(body).includes('owner@example.com'), false);
});

test('self, disposable, unknown and burst referrals do not increment the count', async () => {
  const recent = [Date.now(), Date.now(), Date.now(), Date.now(), Date.now()].join(',');
  seed('owner@example.com', { REFERRAL_CODE: 'ABCD2345', REFERRAL_COUNT: 2, REFERRAL_CREDIT_LOG: recent });
  seed('owner@example.com', {
    REFERRAL_CODE: 'ABCD2345',
    REFERRAL_COUNT: 2,
    REFERRED_BY: 'ABCD2345',
    REFERRAL_CREDIT_LOG: recent,
  });
  seed('fast@example.com', { REFERRED_BY: 'ABCD2345' });
  seed('temp@mailinator.com', { REFERRED_BY: 'ABCD2345' });
  seed('mystery@example.com', { REFERRED_BY: 'ZZZZZZZ2' });
  seed('old@example.com', { REFERRED_BY: 'ABCD2345' }, { createdAt: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString() });

  await postWebhook({ event: 'list_addition', email: 'owner@example.com', list_id: [2] });
  await postWebhook({ event: 'list_addition', email: 'fast@example.com', list_id: [2] });
  await postWebhook({ event: 'list_addition', email: 'temp@mailinator.com', list_id: [2] });
  await postWebhook({ event: 'list_addition', email: 'mystery@example.com', list_id: [2] });
  await postWebhook({ event: 'list_addition', email: 'old@example.com', list_id: [2] });

  assert.equal(store.get('owner@example.com')?.attributes.REFERRAL_COUNT, 2);
  assert.equal(store.get('fast@example.com')?.attributes.REFERRAL_CREDITED, true);
  assert.equal(store.get('temp@mailinator.com')?.attributes.REFERRAL_CREDITED, true);
  assert.equal(store.get('mystery@example.com')?.attributes.REFERRAL_CREDITED, undefined);
  assert.equal(store.get('old@example.com')?.attributes.REFERRAL_CREDITED, true);
});

test('webhook accepts an Authorization bearer secret', async () => {
  process.env.BREVO_WEBHOOK_SECRET = 'shh';
  process.env.BREVO_WEBHOOK_ALLOW_QUERY_SECRET = 'true';
  const warnings = await captureWarnings(async () => {
    const allowed = await postWebhook(ignoredEvent(), {
      secret: 'other',
      headers: { authorization: 'Bearer shh' },
    });
    assert.equal(allowed.status, 200);
    const body = (await allowed.json()) as { reason?: string };
    assert.equal(body.reason, 'ignored');
  });
  assert.deepEqual(warnings, []);
});

test('webhook accepts the X-Webhook-Secret header', async () => {
  process.env.BREVO_WEBHOOK_SECRET = 'shh';
  const warnings = await captureWarnings(async () => {
    const allowed = await postWebhook(ignoredEvent(), { headers: { 'x-webhook-secret': 'shh' } });
    assert.equal(allowed.status, 200);
    const body = (await allowed.json()) as { reason?: string };
    assert.equal(body.reason, 'ignored');
  });
  assert.deepEqual(warnings, []);
});

test('webhook rejects a wrong secret', async () => {
  process.env.BREVO_WEBHOOK_SECRET = 'shh';
  const sameLength = await postWebhook(ignoredEvent(), { headers: { authorization: 'Bearer noo' } });
  assert.equal(sameLength.status, 401);
  const otherLength = await postWebhook(ignoredEvent(), { headers: { 'x-webhook-secret': 'no' } });
  assert.equal(otherLength.status, 401);
});

test('webhook rejects a missing secret', async () => {
  process.env.BREVO_WEBHOOK_SECRET = 'shh';
  const missing = await postWebhook(ignoredEvent());
  assert.equal(missing.status, 401);
});

test('query secret is rejected when the fallback flag is off', async () => {
  process.env.BREVO_WEBHOOK_SECRET = 'shh';
  const warnings = await captureWarnings(async () => {
    const unset = await postWebhook(ignoredEvent(), { secret: 'shh' });
    assert.equal(unset.status, 401);
    process.env.BREVO_WEBHOOK_ALLOW_QUERY_SECRET = 'false';
    const explicit = await postWebhook(ignoredEvent(), { token: 'shh' });
    assert.equal(explicit.status, 401);
  });
  assert.deepEqual(warnings, []);
});

test('query secret is accepted with a warning when the fallback flag is on', async () => {
  process.env.BREVO_WEBHOOK_SECRET = 'shh';
  process.env.BREVO_WEBHOOK_ALLOW_QUERY_SECRET = 'true';
  const warnings = await captureWarnings(async () => {
    const allowed = await postWebhook(ignoredEvent(), { secret: 'shh' });
    assert.equal(allowed.status, 200);
    const body = (await allowed.json()) as { reason?: string };
    assert.equal(body.reason, 'ignored');
  });
  assert.equal(warnings.length, 1);
  const warning = warnings[0] ?? '';
  assert.match(warning, /query string/);
  assert.equal(warning.includes('shh'), false);
  assert.equal(warning.includes('?'), false);
  assert.equal(/https?:/i.test(warning), false);
  assert.equal(warning.includes('littleweekender'), false);
});

test('a single opt-in signup credits the referrer once', async () => {
  seed('owner@example.com', { REFERRAL_CODE: 'ABCD2345', REFERRAL_COUNT: 0 });
  const pending = await postForm({
    EMAIL: 'new@example.com',
    FIRSTNAME: 'Ned',
    REFERRED_BY: 'ABCD2345',
    consent: 'yes',
  });
  assert.equal(pending.status, 303);
  const location = pending.headers.get('location') ?? '';
  assert.match(location, /^https:\/\/preview\.example\.com\/thank-you\/\?code=[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/);
  assert.equal(store.get('owner@example.com')?.attributes.REFERRAL_COUNT, 1);
  assert.equal(store.get('new@example.com')?.attributes.REFERRED_BY, 'ABCD2345');
  assert.equal(store.get('new@example.com')?.attributes.REFERRAL_CREDITED, true);
  assert.equal(store.get('new@example.com')?.attributes.FIRSTNAME, 'Ned');

  const echoed = await postWebhook({ event: 'list_addition', email: 'new@example.com', list_id: [2] });
  const echoedBody = (await echoed.json()) as { credited?: boolean; reason?: string };
  assert.equal(echoedBody.credited, false);
  assert.equal(echoedBody.reason, 'already-processed');
  assert.equal(store.get('owner@example.com')?.attributes.REFERRAL_COUNT, 1);

  const createdEvent = await postWebhook({ event: 'contact_created', email: 'new@example.com', list_id: [2] });
  const createdBody = (await createdEvent.json()) as { credited?: boolean };
  assert.equal(createdBody.credited, false);
  assert.equal(store.get('owner@example.com')?.attributes.REFERRAL_COUNT, 1);

  const instant = await webhook(
    new Request('https://preview.example.com/.netlify/functions/referral-webhook', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json',
        origin: 'https://littleweekender.co.uk',
      },
      body: JSON.stringify({
        email: 'instant@example.com',
        firstName: 'Ivy',
        ref: 'abcd2345',
        consent: true,
        loaded_at: String(Date.now() - 5_000),
      }),
    }),
  );
  assert.equal(instant.status, 200);
  const body = (await instant.json()) as { credited?: boolean; code?: string; referralUrl?: string };
  assert.equal(body.credited, true);
  assert.equal(store.get('owner@example.com')?.attributes.REFERRAL_COUNT, 2);
  assert.equal(body.referralUrl, `https://littleweekender.co.uk/subscribe/?ref=${body.code}`);
  assert.equal(JSON.stringify(body).includes('instant@example.com'), false);
});

test('an existing subscriber keeps their original referrer', async () => {
  seed('owner@example.com', { REFERRAL_CODE: 'ABCD2345', REFERRAL_COUNT: 4 }, { createdAt: '2020-01-01T00:00:00.000Z' });
  const res = await postForm({ EMAIL: 'owner@example.com', consent: 'yes', ref: 'ZZZZZZZ2' });
  assert.equal(res.status, 303);
  assert.equal(store.get('owner@example.com')?.attributes.REFERRED_BY, undefined);
  assert.equal(store.get('owner@example.com')?.attributes.REFERRAL_COUNT, 4);
  assert.equal(store.get('owner@example.com')?.attributes.REFERRAL_CODE, 'ABCD2345');
});

test('leaderboard prefs and the public list omit email addresses', async () => {
  seed('owner@example.com', {
    FIRSTNAME: 'Olivia',
    REFERRAL_CODE: 'ABCD2345',
    REFERRAL_COUNT: 5,
    LEADERBOARD_OPT_IN: false,
  });
  seed('quiet@example.com', {
    FIRSTNAME: 'quiet@example.com',
    REFERRAL_CODE: 'BBBBBBB2',
    REFERRAL_COUNT: 9,
    LEADERBOARD_OPT_IN: true,
    LEADERBOARD_NAME: 'quiet@example.com',
  });

  const saved = await status(
    new Request('https://littleweekender.co.uk/.netlify/functions/referral-status?code=ABCD2345', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        code: 'ABCD2345',
        optIn: true,
        name: 'Olivia',
        town: 'Norwich',
        link: 'https://example.com/olivia',
      }),
    }),
  );
  assert.equal(saved.status, 200);
  const savedBody = (await saved.json()) as { leaderboardOptIn?: boolean; leaderboardTown?: string };
  assert.equal(savedBody.leaderboardOptIn, true);
  assert.equal(savedBody.leaderboardTown, 'Norwich');
  assert.equal(JSON.stringify(savedBody).includes('owner@example.com'), false);

  const rejected = await status(
    new Request('https://littleweekender.co.uk/.netlify/functions/referral-status', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code: 'ABCD2345', optIn: true, link: 'javascript:alert(1)' }),
    }),
  );
  assert.equal(rejected.status, 400);
  assert.equal(store.get('owner@example.com')?.attributes.LEADERBOARD_LINK, 'https://example.com/olivia');

  clearLeaderboardCache();
  const board = await leaderboard(new Request('https://littleweekender.co.uk/.netlify/functions/referral-leaderboard?format=html&min=3'));
  assert.equal(board.status, 200);
  const html = await board.text();
  assert.match(html, /Olivia/);
  assert.match(html, /Norwich/);
  assert.match(html, /https:\/\/example.com\/olivia/);
  assert.match(html, /A Norfolk family/);
  assert.equal(html.includes('owner@example.com'), false);
  assert.equal(html.includes('quiet@example.com'), false);

  clearLeaderboardCache();
  const high = await leaderboard(new Request('https://littleweekender.co.uk/.netlify/functions/referral-leaderboard?min=6'));
  const highBody = (await high.json()) as { referrers?: { name: string }[] };
  assert.deepEqual(
    highBody.referrers?.map((entry) => entry.name),
    ['A Norfolk family'],
  );
});

test('signup honeypot and repeat posts do not credit, and the rate limit hides the IP', async () => {
  seed('owner@example.com', { REFERRAL_CODE: 'ABCD2345', REFERRAL_COUNT: 0 });
  process.env.SUBSCRIBE_IP_SALT = 'test-salt';
  const honeypot = await subscribe(
    new Request('https://littleweekender.co.uk/.netlify/functions/subscribe', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        EMAIL: 'bot@example.com',
        consent: 'yes',
        email_address_check: 'filled',
        REFERRED_BY: 'ABCD2345',
      }),
    }),
    { ip: '203.0.113.20' },
  );
  assert.equal(honeypot.status, 200);
  const honeypotBody = (await honeypot.json()) as { ok?: boolean; code?: string };
  assert.equal(honeypotBody.ok, true);
  assert.equal(honeypotBody.code, undefined);
  assert.equal(store.has('bot@example.com'), false);
  assert.equal(store.get('owner@example.com')?.attributes.REFERRAL_COUNT, 0);

  const created = await subscribe(
    new Request('https://littleweekender.co.uk/.netlify/functions/subscribe', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json',
        origin: 'https://littleweekender.co.uk',
      },
      body: JSON.stringify({
        EMAIL: 'friend@example.com',
        FIRSTNAME: 'Ned',
        consent: true,
        ref: 'abcd2345',
        loaded_at: String(Date.now() - 5_000),
      }),
    }),
    { ip: '203.0.113.21' },
  );
  const createdBody = (await created.json()) as { code?: string; referralUrl?: string };
  assert.equal(created.status, 200);
  assert.match(createdBody.code ?? '', /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/);
  assert.equal(createdBody.referralUrl, `https://littleweekender.co.uk/subscribe/?ref=${createdBody.code}`);
  assert.equal(JSON.stringify(createdBody).includes('friend@example.com'), false);
  assert.equal(store.get('friend@example.com')?.listIds.includes(2), true);
  assert.equal(store.get('owner@example.com')?.attributes.REFERRAL_COUNT, 1);

  const repeat = await subscribe(
    new Request('https://littleweekender.co.uk/.netlify/functions/subscribe', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json',
        origin: 'https://littleweekender.co.uk',
      },
      body: JSON.stringify({
        EMAIL: 'friend@example.com',
        consent: 'yes',
        REFERRED_BY: 'ABCD2345',
        loaded_at: String(Date.now() - 5_000),
      }),
    }),
    { ip: '203.0.113.22' },
  );
  const repeatBody = (await repeat.json()) as { code?: string };
  assert.equal(repeat.status, 200);
  assert.equal(repeatBody.code, undefined);
  assert.equal(store.get('owner@example.com')?.attributes.REFERRAL_COUNT, 1);

  const ip = '198.51.100.8';
  for (let i = 0; i < SIGNUP_RATE_LIMIT; i += 1) {
    const res = await subscribe(
      new Request('https://littleweekender.co.uk/.netlify/functions/subscribe', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json',
          origin: 'https://littleweekender.co.uk',
        },
        body: JSON.stringify({
          EMAIL: `limit${i}@example.com`,
          consent: 'yes',
          loaded_at: String(Date.now() - 5_000),
        }),
      }),
      { ip },
    );
    assert.equal(res.status, 200);
  }
  const blocked = await subscribe(
    new Request('https://littleweekender.co.uk/.netlify/functions/subscribe', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json',
        origin: 'https://littleweekender.co.uk',
      },
      body: JSON.stringify({
        EMAIL: 'limit-last@example.com',
        consent: 'yes',
        loaded_at: String(Date.now() - 5_000),
      }),
    }),
    { ip },
  );
  assert.equal(blocked.status, 429);
  assert.equal(store.has('limit-last@example.com'), false);
  const key = subscribeRateKey(ip);
  assert.equal(key.includes(ip), false);
  assert.equal(key.length, 64);
});

function seed(
  email: string,
  attributes: Record<string, unknown>,
  extra: { createdAt?: string; listIds?: number[] } = {},
): void {
  store.set(email, {
    email,
    createdAt: extra.createdAt ?? new Date().toISOString(),
    listIds: extra.listIds ?? [2],
    attributes: { ...attributes },
  });
}

function ignoredEvent(): { event: string; email: string } {
  return { event: 'unsubscribed', email: 'friend@example.com' };
}

function postWebhook(
  body: unknown,
  options: { secret?: string; token?: string; headers?: Record<string, string> } = {},
): Promise<Response> {
  const params = new URLSearchParams();
  if (options.secret) params.set('secret', options.secret);
  if (options.token) params.set('token', options.token);
  const query = params.size ? `?${params.toString()}` : '';
  return webhook(
    new Request(`https://littleweekender.co.uk/.netlify/functions/referral-webhook${query}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...options.headers },
      body: JSON.stringify(body),
    }),
  );
}

async function captureWarnings(run: () => Promise<void>): Promise<string[]> {
  const lines: string[] = [];
  const original = console.warn;
  console.warn = (...args: unknown[]) => {
    lines.push(args.map((arg) => String(arg)).join(' '));
  };
  try {
    await run();
    return lines;
  } finally {
    console.warn = original;
  }
}

function postForm(fields: Record<string, string>): Promise<Response> {
  const body = {
    loaded_at: String(Date.now() - 5_000),
    ...fields,
  };
  return webhook(
    new Request('https://preview.example.com/.netlify/functions/referral-webhook', {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        origin: 'https://littleweekender.co.uk',
      },
      body: new URLSearchParams(body),
    }),
  );
}

function installBrevo(db: Map<string, Stored>): () => void {
  const previous = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const href = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(href);
    if (url.origin !== 'https://api.brevo.com') throw new Error(`unexpected fetch ${href}`);
    const method = (init?.method ?? 'GET').toUpperCase();
    const headers = new Headers(init?.headers);
    if (headers.get('api-key') !== process.env.BREVO_API_KEY) {
      return new Response(JSON.stringify({ message: 'unauthorized' }), { status: 401 });
    }
    const path = decodeURIComponent(url.pathname.slice('/v3'.length));
    const body = typeof init?.body === 'string' && init.body ? (JSON.parse(init.body) as Record<string, unknown>) : {};

    if (method === 'GET' && path === '/contacts') {
      let contacts = [...db.values()];
      const filter = url.searchParams.get('filter') ?? '';
      if (filter) {
        const code = /equals\(REFERRAL_CODE,"([A-Z2-9]+)"\)/.exec(filter);
        if (code) {
          contacts = contacts.filter((contact) => contact.attributes.REFERRAL_CODE === code[1]);
        } else if (filter.includes('LEADERBOARD_OPT_IN')) {
          contacts = contacts.filter((contact) => {
            const flag = contact.attributes.LEADERBOARD_OPT_IN;
            return flag === true || flag === 'true' || flag === 'yes';
          });
        } else {
          return new Response(JSON.stringify({ message: 'bad filter' }), { status: 400 });
        }
      }
      return json({ contacts, count: contacts.length });
    }

    if (path.startsWith('/contacts/') && path !== '/contacts/doubleOptinConfirmation') {
      const email = path.slice('/contacts/'.length).toLowerCase();
      const current = db.get(email);
      if (method === 'GET') {
        if (!current) return new Response(JSON.stringify({ code: 'document_not_found' }), { status: 404 });
        return json(current);
      }
      if (method === 'PUT') {
        if (!current) return new Response(JSON.stringify({ code: 'document_not_found' }), { status: 404 });
        const attributes = (body.attributes ?? {}) as Record<string, unknown>;
        current.attributes = { ...current.attributes, ...attributes };
        return new Response(null, { status: 204 });
      }
    }

    if (method === 'POST' && (path === '/contacts' || path === '/contacts/doubleOptinConfirmation')) {
      const email = String(body.email ?? '').toLowerCase();
      if (!email || db.has(email)) {
        return new Response(JSON.stringify({ code: 'duplicate_parameter', message: 'duplicate' }), { status: 400 });
      }
      const listIds = Array.isArray(body.listIds)
        ? body.listIds.map((id) => Number(id))
        : Array.isArray(body.includeListIds)
          ? body.includeListIds.map((id) => Number(id))
          : [];
      db.set(email, {
        email,
        createdAt: new Date().toISOString(),
        listIds,
        attributes: { ...((body.attributes ?? {}) as Record<string, unknown>) },
      });
      return json({ id: db.size }, 201);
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
