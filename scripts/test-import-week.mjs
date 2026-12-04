import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { ImportWeekError, importWeek } from './import-week.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fixturePath = path.join(root, 'scripts/fixtures/2026-11-30-events.json');
const scriptPath = path.join(root, 'scripts/import-week.mjs');
const WEEK = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'];

const FORBIDDEN_KEYS = new Set([
  'evidence',
  'considered_not_used',
  'excluded',
  'blockers',
  'utm_content',
  'check',
  'facts',
  'hook',
  'img',
  'issue',
  'window',
]);

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function assertNoForbiddenKeys(value, trail = 'week') {
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertNoForbiddenKeys(item, `${trail}[${index}]`));
    return;
  }
  if (!value || typeof value !== 'object') return;
  for (const [key, child] of Object.entries(value)) {
    assert.equal(FORBIDDEN_KEYS.has(key), false, `${trail}.${key} should be stripped`);
    assertNoForbiddenKeys(child, `${trail}.${key}`);
  }
}

function botEvent(overrides = {}) {
  return {
    id: 'test-event',
    day: '2026-12-03',
    title: 'Test event',
    hook: 'A short hook',
    town: 'Norwich',
    price: 'Free',
    age: 'All ages',
    url: 'https://example.com/event',
    ...overrides,
  };
}

function botWeek(events, extra = {}) {
  return {
    window: '2026-11-30..2026-12-06',
    subject: 'Test subject',
    preheader: 'Test preheader',
    events,
    ...extra,
  };
}

function runCli(args) {
  return spawnSync(process.execPath, [scriptPath, ...args], {
    cwd: root,
    encoding: 'utf8',
  });
}

test('maps the 30 Nov 2026 newsletter export and strips internal fields', () => {
  const raw = readJson(fixturePath);
  const { week, warnings } = importWeek(raw);
  const again = importWeek(week);

  assert.equal(week.meta.week_start, '2026-11-30');
  assert.equal(week.meta.week_end, '2026-12-06');
  assert.equal(week.meta.subject, raw.subject);
  assert.equal(week.meta.preheader, raw.preheader);
  assert.equal(week.meta.intro, raw.preheader);
  assert.equal(week.meta.preview, raw.preheader);
  assert.equal(week.meta.verified_on, '2026-11-29');
  assert.equal(week.events.length, 6);
  assert.equal(week.also_this_week.length, 2);
  assert.deepEqual(Object.keys(week), ['meta', 'events', 'also_this_week']);

  const [woolly, elf, banham, carols, pole, santa] = week.events;
  assert.equal(woolly.id, 'blickling-woolly');
  assert.equal(woolly.pick, true);
  assert.equal(woolly.name, raw.events[0].title);
  assert.equal(woolly.blurb, raw.events[0].hook);
  assert.equal(woolly.caveat, raw.events[0].facts);
  assert.equal(woolly.area, 'Blickling, nr Aylsham');
  assert.equal(woolly.place, 'Blickling, nr Aylsham');
  assert.equal(woolly.when_label, raw.events[0].when);
  assert.equal(woolly.times, raw.events[0].when_short);
  assert.equal(woolly.price, raw.events[0].price);
  assert.equal(woolly.price_tier, 'paid');
  assert.equal(woolly.ages, 'All ages');
  assert.equal(woolly.age_min, 0);
  assert.equal(woolly.age_max, null);
  assert.equal(woolly.booking, 'No booking needed');
  assert.equal(woolly.url, raw.events[0].url);
  assert.deepEqual(woolly.dates, WEEK);
  assert.equal(woolly.image.url, raw.events[0].img.url);
  assert.equal(woolly.image.alt, raw.events[0].img.alt);
  assert.equal(woolly.image.author, 'Philip Halling');
  assert.equal(woolly.image.licence, 'CC BY-SA 2.0');
  assert.equal(woolly.image.licence_url, 'https://creativecommons.org/licenses/by-sa/2.0');
  assert.equal(woolly.image.source_page, raw.events[0].img.source_page);
  assert.equal(woolly.image.check, undefined);
  assert.equal(elf.id, 'highlodge-elf');
  assert.equal(elf.emoji, '🧝');
  assert.equal(elf.colour, '#DDF0D5');
  assert.equal(elf.image, undefined);
  assert.equal(elf.when_label, 'Daily, sheets 9am–4pm');
  assert.equal(elf.times, '9am–4pm');
  assert.equal(elf.price_tier, 'free');
  assert.equal(elf.price_band, 'Free');
  assert.equal(elf.tags.includes('festive'), true);
  assert.deepEqual(elf.dates, WEEK);
  assert.deepEqual(banham.dates, WEEK.slice(1));
  assert.equal(banham.price_tier, 'paid');
  assert.deepEqual(carols.dates, ['2026-12-03']);
  assert.equal(carols.times, '5–6pm');
  assert.equal(carols.price_tier, 'free');
  assert.equal(carols.indoor, false);
  assert.equal(carols.tags.includes('outdoor'), true);
  assert.deepEqual(pole.dates, ['2026-12-05', '2026-12-06']);
  assert.equal(pole.price_band, '££');
  assert.equal(pole.age_min, 0);
  assert.deepEqual(santa.dates, ['2026-12-05', '2026-12-06']);
  assert.equal(santa.id, 'mon-father-christmas');
  assert.equal(santa.ages, 'Little ones');
  assert.equal(santa.age_min, null);
  assert.equal(santa.indoor, true);
  assert.equal(santa.tags.includes('festive'), true);

  const [luminate, sealife] = week.also_this_week;
  assert.equal(luminate.id, 'luminate-sandringham');
  assert.equal(luminate.name, raw.also_this_week[0].title);
  assert.equal(luminate.blurb, raw.also_this_week[0].text);
  assert.equal(luminate.place, 'Sandringham');
  assert.equal(luminate.area, 'Sandringham');
  assert.equal(luminate.price, 'From £15.95');
  assert.equal(luminate.booking, 'Pre-book');
  assert.equal(luminate.ages, 'All ages');
  assert.deepEqual(luminate.dates, WEEK);
  assert.equal(sealife.id, 'sealife-santa');
  assert.equal(sealife.place, 'SEA LIFE Great Yarmouth');
  assert.equal(sealife.price, 'Check when you book');
  assert.deepEqual(sealife.dates, ['2026-12-05', '2026-12-06']);

  const dumped = JSON.stringify(week);
  assert.equal(dumped.includes('christmas-blickling-estate'), false);
  assert.equal(dumped.includes('Thursford'), false);
  assert.equal(dumped.includes('BeWILDerwood'), false);
  assert.equal(dumped.includes('high-lodge-elf'), false);
  assert.equal(dumped.includes('museum-norwich-santa'), false);
  assert.equal(dumped.includes('not of this event'), false);
  assert.equal(dumped.includes('17699B'), false);
  assert.equal(/\bjames\b/i.test(dumped), false);
  assertNoForbiddenKeys(week);
  assert.equal(
    warnings.some((warning) => warning.includes('research notes')),
    true,
  );
  assert.equal(
    warnings.some((warning) => warning.includes('Check when you book')),
    true,
  );

  for (const event of [...week.events, ...week.also_this_week]) {
    for (const date of event.dates) {
      assert.equal(date >= week.meta.week_start && date <= week.meta.week_end, true, event.id);
    }
  }

  assert.deepEqual(again.week, week);
});

test('keeps an explicit dates array and strips fields the loader must not publish', () => {
  const normalised = readJson(path.join(root, 'src/data/weeks/2026-11-30.json'));
  const { week } = importWeek(normalised);
  const again = importWeek(week);

  assert.equal(week.events.length, normalised.events.length);
  assert.deepEqual(week.events[0].dates, normalised.events[0].dates);
  assert.equal(week.events[0].blurb, normalised.events[0].blurb);
  assert.equal(week.events[0].name, normalised.events[0].name);
  assert.equal(week.events[3].dates.length, 1);
  assert.equal(week.meta.intro, normalised.meta.intro);
  assert.equal(JSON.stringify(week).includes('ROARR'), false);
  assert.equal(JSON.stringify(week).includes('christmas-blickling-estate'), false);
  assertNoForbiddenKeys(week);
  assert.deepEqual(again.week, week);

  const earlier = readJson(path.join(root, 'src/data/weeks/2026-11-23.json'));
  const imported = importWeek(earlier);
  assert.equal(imported.week.events[0].image.alt, earlier.events[0].alt);
  assert.equal(imported.week.events[0].image.author, 'John Salmon');
  assert.equal(JSON.stringify(imported.week).includes('founder approval'), false);
  assert.equal(JSON.stringify(imported.week).includes('unsubscribe'), false);
  assertNoForbiddenKeys(imported.week);
  assert.deepEqual(importWeek(imported.week).week, imported.week);
});

test('expands daily and weekend windows inside the issue week', () => {
  const daily = importWeek(
    botWeek([
      botEvent({
        id: 'daily',
        day: '2026-11-30',
        when: 'Daily until 4 Jan',
      }),
    ]),
  );
  assert.deepEqual(daily.week.events[0].dates, WEEK);

  const weekends = importWeek(
    botWeek([
      botEvent({
        id: 'weekends',
        day: '',
        hook: '',
        title: 'Weekend trail',
        facts: 'Weekends 28 Nov-20 Dec. Price is on the door.',
        caveat: 'Bring a coat.',
      }),
    ]),
  );
  assert.deepEqual(weekends.week.events[0].dates, ['2026-12-05', '2026-12-06']);
  assert.equal(weekends.week.events[0].caveat, 'Bring a coat.');

  const span = importWeek(
    botWeek([botEvent({ id: 'span', day: '2026-12-01', when: 'Open 5-6 Dec' })]),
  );
  assert.deepEqual(span.week.events[0].dates, ['2026-12-05', '2026-12-06']);

  const clipped = importWeek(
    botWeek([
      botEvent({
        id: 'clipped',
        dates: ['2026-11-29', '2026-12-01', '2026-12-08'],
        when: 'Daily until 4 Jan',
      }),
    ]),
  );
  assert.deepEqual(clipped.week.events[0].dates, ['2026-12-01']);
  assert.equal(
    clipped.warnings.some((warning) => warning.includes('dropped 2 date')),
    true,
  );

  const priced = importWeek(botWeek([botEvent({ price: '£4 entry', age: 'Ages 3–5' })]));
  assert.equal(priced.week.events[0].price_tier, 'under5');
  assert.equal(priced.week.events[0].age_min, 3);
  assert.equal(priced.week.events[0].age_max, 5);

  const renamed = importWeek(
    botWeek([
      botEvent({ id: 'same', title: 'First' }),
      botEvent({ id: 'same', title: 'Second', day: '2026-12-04' }),
    ]),
  );
  assert.deepEqual(
    renamed.week.events.map((event) => event.id),
    ['same', 'same-2'],
  );
});

test('rejects invalid weeks and a founder name', () => {
  assert.throws(() => importWeek(botWeek([])), /at least 1 event/);
  assert.throws(() => importWeek({ window: '2026-13-01..2026-13-07', subject: 'Test', events: [botEvent()] }), /not a real calendar date/);
  assert.throws(() => importWeek(botWeek([botEvent()], { window: '2026-12-06..2026-11-30' })), /before week_start/);
  assert.throws(() => importWeek(botWeek([botEvent({ title: '  ' })])), /missing a title/);
  assert.throws(() => importWeek(botWeek([botEvent({ town: '' })])), /missing a town/);
  assert.throws(() => importWeek(botWeek([botEvent({ price: '' })])), /missing a price/);
  assert.throws(() => importWeek(botWeek([botEvent({ age: '' })])), /missing an age/);
  assert.throws(() => importWeek(botWeek([botEvent({ url: 'javascript:alert(1)' })])), /invalid url/);
  assert.throws(() => importWeek(botWeek([botEvent({ title: 'A walk with James' })])), /founder name/);
  assert.throws(
    () => importWeek(botWeek([botEvent({ img: { url: 'https://example.com/a.jpg', alt: 'Hall', author: 'James Palmer' } })])),
    /founder name/,
  );

  const allowed = importWeek(botWeek([botEvent({ title: 'A walk with James' })]), { allowName: true });
  assert.equal(allowed.week.events[0].name, 'A walk with James');
  assert.equal(allowed.warnings.some((warning) => warning.includes('--allow-name')), true);

  const jameson = importWeek(botWeek([botEvent({ title: 'Jameson Hall crafts', town: 'Norwich' })]));
  assert.equal(jameson.week.events[0].name, 'Jameson Hall crafts');

  const stripped = importWeek(
    botWeek([
      botEvent({
        url: 'https://example.com/event?utm_content=secret&ok=1',
        evidence: ['https://example.com/secret-evidence'],
        utm_content: 'secret-utm',
      }),
    ], { considered_not_used: { Hidden: 'nope' }, excluded: [], blockers: ['internal'] }),
  );
  assert.equal(stripped.week.events[0].url.includes('utm_content'), false);
  assert.equal(stripped.week.events[0].url.includes('ok=1'), true);
  assert.equal(JSON.stringify(stripped.week).includes('secret-evidence'), false);
  assert.equal(JSON.stringify(stripped.week).includes('secret-utm'), false);
  assertNoForbiddenKeys(stripped.week);

  const errors = [];
  try {
    importWeek(
      botWeek([
        botEvent({ id: 'one', price: '' }),
        botEvent({ id: 'two', url: 'notaurl', title: 'Second event' }),
      ]),
    );
  } catch (error) {
    assert.equal(error instanceof ImportWeekError, true);
    errors.push(error.message);
  }
  assert.equal(errors[0].includes('missing a price'), true);
  assert.equal(errors[0].includes('invalid url'), true);
});

test('resolves lat/lng from the venue lookup and flags an unknown venue', () => {
  const resolved = importWeek(
    botWeek([botEvent({ town: 'Blickling, nr Aylsham', title: 'A day at Blickling Hall' })]),
  );
  assert.equal(resolved.week.events[0].lat, 52.8117);
  assert.equal(resolved.week.events[0].lng, 1.2318);
  assert.equal(
    resolved.warnings.some((warning) => warning.includes('venue is not in the lookup')),
    false,
  );

  const explicit = importWeek(botWeek([botEvent({ lat: 52.5, lng: 1.2, town: 'Atlantis' })]));
  assert.equal(explicit.week.events[0].lat, 52.5);
  assert.equal(explicit.week.events[0].lng, 1.2);

  const unknown = importWeek(botWeek([botEvent({ town: 'Atlantis' })]));
  assert.equal(unknown.week.events[0].lat, undefined);
  assert.equal(
    unknown.warnings.some((warning) => warning.includes('venue is not in the lookup')),
    true,
  );

  const fixture = importWeek(readJson(fixturePath));
  for (const event of [...fixture.week.events, ...fixture.week.also_this_week]) {
    assert.equal(typeof event.lat, 'number', event.name);
    assert.equal(typeof event.lng, 'number', event.name);
  }
});

test('dry-run prints a summary and does not write', () => {
  const weekFile = path.join(root, 'src/data/weeks/2026-11-30.json');
  const before = fs.readFileSync(weekFile);
  const result = runCli([fixturePath, '--dry-run']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Week: 2026-11-30 \.\. 2026-12-06/);
  assert.match(result.stdout, /Events: 6/);
  assert.match(result.stdout, /Also this week: 2/);
  assert.match(result.stdout, /Warnings:/);
  assert.match(result.stdout, /Dry run: no file written/);
  assert.match(result.stdout, /src\/data\/weeks\/2026-11-30\.json/);
  assert.equal(fs.readFileSync(weekFile).equals(before), true);
  assert.equal(result.stdout.includes('james'), false);
});

test('the CLI writes pretty JSON and exits non-zero on bad input', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'import-week-'));
  try {
    const out = path.join(dir, 'week.json');
    const written = runCli([fixturePath, '--out', out]);
    assert.equal(written.status, 0, written.stderr);
    assert.match(written.stdout, /Wrote /);
    const text = fs.readFileSync(out, 'utf8');
    assert.equal(text.endsWith('\n'), true);
    assert.equal(text.includes('\n  "meta"'), true);
    const parsed = JSON.parse(text);
    assert.deepEqual(parsed, importWeek(readJson(fixturePath)).week);

    const missing = runCli([path.join(dir, 'missing.json')]);
    assert.notEqual(missing.status, 0);
    assert.match(missing.stderr, /File not found/);

    const bad = path.join(dir, 'bad.json');
    fs.writeFileSync(bad, '{');
    const invalid = runCli([bad]);
    assert.notEqual(invalid.status, 0);
    assert.match(invalid.stderr, /Could not parse JSON/);

    const named = path.join(dir, 'named.json');
    fs.writeFileSync(named, JSON.stringify(botWeek([botEvent({ title: 'Hello James' })])));
    const refused = runCli([named, '--out', path.join(dir, 'nope.json')]);
    assert.notEqual(refused.status, 0);
    assert.match(refused.stderr, /founder name/);
    assert.equal(fs.existsSync(path.join(dir, 'nope.json')), false);

    const allowed = runCli([named, '--allow-name', '--out', path.join(dir, 'yes.json')]);
    assert.equal(allowed.status, 0, allowed.stderr);
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'yes.json'), 'utf8')).events[0].name, 'Hello James');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
