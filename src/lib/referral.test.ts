import assert from 'node:assert/strict';
import test from 'node:test';
import { decideCredit, isDisposableEmail } from './referral-credit.ts';
import {
  REFERRAL_ALPHABET,
  codeFromInput,
  generateReferralCode,
  isValidReferralCode,
  leaderboardName,
  normaliseReferralCode,
  personalShare,
  progressNudge,
  renderLeaderboard,
  resolveThreshold,
  sanitiseHttpUrl,
  sanitiseLabel,
  sortReferrers,
  toPublicReferrer,
  whatsappMessage,
} from './referral.ts';

test('codes use a 7 or 8 character unambiguous alphabet', () => {
  assert.equal(REFERRAL_ALPHABET.length, 32);
  assert.equal(/[0O1Il]/.test(REFERRAL_ALPHABET), false);
  const seen = new Set<string>();
  for (let i = 0; i < 200; i++) {
    const code = generateReferralCode();
    assert.equal(code.length, 8);
    assert.equal(isValidReferralCode(code), true);
    seen.add(code);
  }
  assert.equal(seen.size, 200);
  assert.equal(normaliseReferralCode('ab23cd45'), 'AB23CD45');
  assert.equal(normaliseReferralCode('AB23CD4O'), '');
  assert.equal(normaliseReferralCode('share'), '');
  assert.equal(codeFromInput('https://littleweekender.co.uk/subscribe?ref=ab23cd45'), 'AB23CD45');
});

test('share messages keep the programme wording and add UTMs', () => {
  const share = personalShare('ABCD2345', 'thank-you');
  assert.equal(share.url, 'https://littleweekender.co.uk/subscribe/?ref=ABCD2345');
  const whatsapp = decodeURIComponent(share.whatsapp.slice('https://wa.me/?text='.length));
  assert.equal(whatsapp, whatsappMessage(whatsapp.slice(whatsapp.lastIndexOf('https://'))));
  assert.match(whatsapp, /I thought you might like this — Little Weekender/);
  assert.match(whatsapp, /kids \(0–10\) in Norfolk/);
  assert.match(whatsapp, /every Thursday evening/);
  assert.match(whatsapp, /utm_source=whatsapp/);
  assert.match(whatsapp, /utm_medium=share/);
  assert.match(whatsapp, /utm_campaign=referral/);
  assert.match(whatsapp, /utm_content=thank-you/);
  assert.match(whatsapp, /ref=ABCD2345/);

  const body = decodeURIComponent(share.email.split('body=')[1] ?? '');
  assert.match(body, /every Thursday evening/);
  assert.doesNotMatch(body, /Sunday/i);
  assert.doesNotMatch(whatsapp, /Sunday/i);
  assert.match(body, /children aged 0–10/);
  assert.match(body, /\(I use it myself\.\)/);
  assert.match(body, /utm_source=email/);
  assert.match(share.email, /^mailto:\?subject=A%20free%20Norfolk%20family%20email%2C%20every%20Thursday%20evening/);
});

test('nudge copy follows the ladder', () => {
  assert.match(progressNudge(0), /activity pack/i);
  assert.match(progressNudge(1), /Two more/);
  assert.match(progressNudge(2), /One more for The Secret List/);
  assert.match(progressNudge(4), /At 5/);
  assert.match(progressNudge(9), /At 10/);
  assert.match(progressNudge(10), /season-pass/);
  assert.match(progressNudge(25), /both draws/);
});

test('public referrers drop emails and stay under the threshold', () => {
  assert.equal(
    toPublicReferrer({ LEADERBOARD_OPT_IN: true, REFERRAL_COUNT: 2, FIRSTNAME: 'Sam', EMAIL: 'sam@example.com' }, 3),
    null,
  );
  const entry = toPublicReferrer(
    {
      EMAIL: 'sam@example.com',
      LEADERBOARD_OPT_IN: 'yes',
      REFERRAL_COUNT: '4',
      LEADERBOARD_NAME: 'Sam',
      LEADERBOARD_TOWN: 'Holt',
      LEADERBOARD_LINK: 'https://example.com/sam',
    },
    3,
  );
  assert.deepEqual(entry, { name: 'Sam', count: 4, town: 'Holt', link: 'https://example.com/sam' });
  assert.equal(leaderboardName('  Sam  ', 'sam@example.com'), 'Sam');
  assert.equal(leaderboardName('sam@example.com', ''), 'A Norfolk family');
});

test('leaderboard exports escape names and can be sorted', () => {
  const entries = sortReferrers([
    { name: 'Bea', count: 3, town: 'Wells' },
    { name: '<Sam>', count: 5 },
  ]);
  const html = renderLeaderboard(entries, 3, 'html', '2026-12-02T00:00:00.000Z').body;
  assert.match(html, /&lt;Sam&gt;/);
  assert.doesNotMatch(html, /<Sam>/);
  assert.match(html, /Bea, Wells — 3 referrals/);
  const markdown = renderLeaderboard(entries, 3, 'md', '2026-12-02T00:00:00.000Z').body;
  assert.match(markdown, /1\. Sam — 5 referrals/);
  assert.match(markdown, /2\. Bea, Wells — 3 referrals/);
  const parsed = JSON.parse(renderLeaderboard(entries, 3, 'json', '2026-12-02T00:00:00.000Z').body) as {
    referrers: { name: string }[];
  };
  assert.deepEqual(
    parsed.referrers.map((entry) => entry.name),
    ['<Sam>', 'Bea'],
  );
});

test('links and labels are tightened before they are stored', () => {
  assert.equal(sanitiseHttpUrl('https://example.com/cafe'), 'https://example.com/cafe');
  assert.equal(sanitiseHttpUrl('http://example.com'), 'http://example.com/');
  assert.equal(sanitiseHttpUrl('javascript:alert(1)'), '');
  assert.equal(sanitiseHttpUrl('https://user:pass@example.com'), '');
  assert.equal(sanitiseHttpUrl('http://localhost/secret'), '');
  assert.equal(sanitiseLabel('  Mary-Jane  ', 40), 'Mary-Jane');
  assert.equal(sanitiseLabel('Sam <script>', 40), 'Sam script');
  assert.equal(resolveThreshold(null, ''), 3);
  assert.equal(resolveThreshold('4', '3'), 4);
  assert.equal(resolveThreshold('0', '3'), 1);
  assert.equal(resolveThreshold('1000', ''), 100);
});

test('credit decision blocks self, disposable, old and burst referrals', () => {
  const now = Date.now();
  const base = {
    email: 'friend@example.com',
    ownCode: 'NEWCODE2',
    referredBy: 'ABCD2345',
    referrerEmail: 'owner@example.com',
    referrerFound: true,
    alreadyProcessed: false,
    createdAtMs: now,
    nowMs: now,
    recentCreditMs: [] as number[],
    disposable: false,
  };
  assert.equal(decideCredit(base).action, 'credit');
  assert.equal(decideCredit({ ...base, alreadyProcessed: true }).reason, 'already-processed');
  assert.equal(decideCredit({ ...base, referredBy: '' }).reason, 'no-referrer');
  assert.equal(decideCredit({ ...base, referredBy: 'share' }).reason, 'invalid-code');
  assert.equal(decideCredit({ ...base, email: 'a@mailinator.com' }).reason, 'disposable-email');
  assert.equal(decideCredit({ ...base, ownCode: 'ABCD2345' }).reason, 'self-code');
  assert.equal(decideCredit({ ...base, referrerEmail: 'Friend@Example.com', email: 'friend@example.com' }).reason, 'self-email');
  assert.equal(decideCredit({ ...base, createdAtMs: now - 61 * 24 * 60 * 60 * 1000 }).reason, 'existing-subscriber');
  assert.equal(decideCredit({ ...base, referrerFound: false }).reason, 'unknown-code');
  assert.equal(decideCredit({ ...base, recentCreditMs: [now, now, now, now, now] }).action, 'hold');
  assert.equal(isDisposableEmail('person@yopmail.com'), true);
  assert.equal(isDisposableEmail('person@example.com'), false);
});
