import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  MAX_SIGNUP_AGE_MS,
  MIN_SIGNUP_MS,
  SIGNUP_CLOCK_SKEW_MS,
  SIGNUP_EMAIL,
  SIGNUP_NAME,
  SIGNUP_NAME_MAX,
  SIGNUP_ORIGIN,
  SIGNUP_REFRESH,
  SIGNUP_TOO_FAST,
  checkSignupPayload,
  checkSignupTiming,
  evaluateSignup,
  signupOriginAllowed,
} from './subscribe-guard.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const now = Date.parse('2026-12-17T12:00:00.000Z');

test('origin allows the live site, www, Netlify previews, and localhost', () => {
  assert.equal(signupOriginAllowed('https://littleweekender.co.uk', null), true);
  assert.equal(signupOriginAllowed('https://www.littleweekender.co.uk', null), true);
  assert.equal(signupOriginAllowed('https://littleweekender.netlify.app', null), true);
  assert.equal(signupOriginAllowed('https://deploy-preview-12--littleweekender.netlify.app', null), true);
  assert.equal(signupOriginAllowed('https://random-branch.netlify.app', null), true);
  assert.equal(signupOriginAllowed('http://localhost:4321', null), true);
  assert.equal(signupOriginAllowed('http://127.0.0.1:8888', null), true);
  assert.equal(signupOriginAllowed('http://[::1]:4321', null), true);
  assert.equal(signupOriginAllowed(null, 'https://littleweekender.co.uk/subscribe/'), true);
  assert.equal(signupOriginAllowed('', 'https://www.littleweekender.co.uk/'), true);
});

test('origin rejects missing, cross-site, and downgraded hosts', () => {
  assert.equal(signupOriginAllowed(null, null), false);
  assert.equal(signupOriginAllowed('', ''), false);
  assert.equal(signupOriginAllowed('null', null), false);
  assert.equal(signupOriginAllowed('https://evil.example', null), false);
  assert.equal(signupOriginAllowed('https://littleweekender.co.uk.evil.com', null), false);
  assert.equal(signupOriginAllowed('https://notlittleweekender.co.uk', null), false);
  assert.equal(signupOriginAllowed('http://littleweekender.co.uk', null), false);
  assert.equal(signupOriginAllowed('http://foo.netlify.app', null), false);
  assert.equal(signupOriginAllowed('https://evil.example', 'https://littleweekender.co.uk/'), false);
  assert.equal(signupOriginAllowed(null, 'https://evil.example/subscribe'), false);
});

test('timing accepts a real pause and rejects instant, missing, and stale values', () => {
  assert.equal(checkSignupTiming(String(now - MIN_SIGNUP_MS), now), 'ok');
  assert.equal(checkSignupTiming(now - 5_000, now), 'ok');
  assert.equal(checkSignupTiming(String(now - 500), now), 'too-fast');
  assert.equal(checkSignupTiming(String(now), now), 'too-fast');
  assert.equal(checkSignupTiming(String(now + 30_000), now), 'too-fast');
  assert.equal(checkSignupTiming(String(now + SIGNUP_CLOCK_SKEW_MS + 1_000), now), 'refresh');
  assert.equal(checkSignupTiming(String(now - MAX_SIGNUP_AGE_MS - 1_000), now), 'refresh');
  assert.equal(checkSignupTiming(undefined, now), 'refresh');
  assert.equal(checkSignupTiming('', now), 'refresh');
  assert.equal(checkSignupTiming('nope', now), 'refresh');
  assert.equal(checkSignupTiming('1700000000', now), 'refresh');
});

test('payload accepts normal parent emails and names, including non-uk domains', () => {
  for (const email of [
    'parent@gmail.com',
    'Parent+norfolk@Gmail.com',
    'parent.name@icloud.com',
    'parent@outlook.com',
    'parent@hotmail.com',
    'parent@yahoo.com',
    'parent@yahoo.co.uk',
    'parent@btinternet.com',
    'someone@gmx.at',
    'someone@ozemail.com.au',
    'someone@instantrequest.com',
  ]) {
    const result = checkSignupPayload(email, 'Mary-Jane');
    assert.equal(result.ok, true, email);
  }
  const accented = checkSignupPayload('parent@gmail.com', 'Siân');
  assert.deepEqual(accented, { ok: true, email: 'parent@gmail.com', firstName: 'Siân' });
  assert.equal(checkSignupPayload('parent@gmail.com', "O'Brien").ok, true);
  assert.equal(checkSignupPayload('parent@gmail.com', 'José').ok, true);
  assert.equal(checkSignupPayload('parent@gmail.com', '').ok, true);
  assert.equal(checkSignupPayload('parent@gmail.com.', 'Ann Marie').ok, true);
  assert.equal(checkSignupPayload('parent@gmail.com', 'a'.repeat(SIGNUP_NAME_MAX)).ok, true);
});

test('payload rejects malformed emails and names that carry a url, html, or control characters', () => {
  for (const email of [
    'not-an-email',
    'a@b',
    'a@b.c',
    'user@domain..com',
    '<script>@x.com',
    'user@gmail.com\nbcc:spam@evil.com',
    'name <parent@gmail.com>',
    `${'a'.repeat(250)}@gmail.com`,
    '',
  ]) {
    const result = checkSignupPayload(email, 'Sam');
    assert.equal(result.ok, false, email);
    if (!result.ok) assert.equal(result.error, SIGNUP_EMAIL);
  }
  for (const name of [
    'http://spam.test',
    'See https://spam.test/offer',
    'www.spam.test',
    'javascript:alert(1)',
    '<b>Sam</b>',
    'Sam&#39;',
    'Sam\u0000',
    'a'.repeat(SIGNUP_NAME_MAX + 1),
    'visit spam.com today',
  ]) {
    const result = checkSignupPayload('parent@gmail.com', name);
    assert.equal(result.ok, false, name);
    if (!result.ok) assert.equal(result.error, SIGNUP_NAME);
  }
});

test('evaluateSignup silences a honeypot before other checks', () => {
  const decision = evaluateSignup({
    body: { EMAIL: 'not-an-email', website: 'http://spam.test', consent: 'yes' },
    origin: null,
    referer: null,
    now,
  });
  assert.deepEqual(decision, { action: 'silent' });
});

test('evaluateSignup reports origin, timing, and payload failures', () => {
  const origin = evaluateSignup({
    body: { EMAIL: 'parent@gmail.com', consent: 'yes', loaded_at: String(now - 5_000) },
    origin: null,
    referer: null,
    now,
  });
  assert.deepEqual(origin, { action: 'reject', status: 403, error: SIGNUP_ORIGIN });

  const fast = evaluateSignup({
    body: { EMAIL: 'parent@gmail.com', consent: 'yes', loaded_at: String(now) },
    origin: 'https://littleweekender.co.uk',
    referer: null,
    now,
  });
  assert.deepEqual(fast, { action: 'reject', status: 400, error: SIGNUP_TOO_FAST });

  const missing = evaluateSignup({
    body: { EMAIL: 'parent@gmail.com', consent: 'yes' },
    origin: 'https://www.littleweekender.co.uk',
    referer: null,
    now,
  });
  assert.deepEqual(missing, { action: 'reject', status: 400, error: SIGNUP_REFRESH });
});

test('the signup script is client-side and the content security policy still allows it', () => {
  const form = readFileSync(join(root, 'src/components/SubscribeForm.astro'), 'utf8');
  const layout = readFileSync(join(root, 'src/layouts/Base.astro'), 'utf8');
  const css = readFileSync(join(root, 'src/styles/global.css'), 'utf8');
  const toml = readFileSync(join(root, 'netlify.toml'), 'utf8');
  const csp = /Content-Security-Policy = "([^"]+)"/.exec(toml)?.[1] ?? '';

  assert.match(form, /name="website"/);
  assert.match(form, /tabindex="-1"/);
  assert.match(form, /autocomplete="off"/);
  assert.match(form, /aria-hidden="true"/);
  assert.match(form, /name="loaded_at" value=""/);
  assert.equal(form.includes('Date.now'), false);

  assert.match(layout, /var startedAt = Date\.now\(\)/);
  assert.match(layout, /data-signup-loaded/);
  assert.match(css, /\.hp input\[type='text'\][\s\S]*min-height:\s*0/);

  assert.match(csp, /script-src[^;]*'unsafe-inline'/);
  assert.match(csp, /form-action 'self'/);
  assert.match(csp, /connect-src[^;]*'self'/);
});
