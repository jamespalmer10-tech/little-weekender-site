import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import {
  ImportWeekError,
  cleanPublicAvailability,
  cleanPublicCaveat,
  extractPostalAddress,
  importWeek as importWeekRaw,
  stripDatedCheckNotes,
} from './import-week.mjs';

const tinyPng = await sharp({
  create: { width: 24, height: 16, channels: 3, background: '#336699' },
}).png().toBuffer();

async function fakeFetch() {
  return { ok: true, status: 200, contentType: 'image/png', bytes: tinyPng };
}

function importWeek(input, options = {}) {
  return importWeekRaw(input, { fetchImage: fakeFetch, ...options });
}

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
    image_url: 'https://example.com/photo.png',
    image_alt: 'A test photo of the event',
    image_credit: 'Photo: Tester / CC BY 4.0',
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

function runCliAsync(args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [scriptPath, ...args], { cwd: root });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    child.on('close', (status) => resolve({ status, stdout, stderr }));
  });
}

test('maps the 30 Nov 2026 newsletter export and strips internal fields', async () => {
  const raw = readJson(fixturePath);
  await assert.rejects(importWeek(raw), /missing image_url/);
  const { week, warnings } = await importWeek(raw, { allowMissingImages: true });
  const again = await importWeek(week, { allowMissingImages: true });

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
  assert.equal(woolly.image.src, '/event-images/blickling-woolly-2026-11-30.webp');
  assert.equal(Object.hasOwn(woolly.image, 'url'), false);
  assert.equal(woolly.image.alt, raw.events[0].img.alt);
  assert.equal(woolly.image.credit, 'Photo: Philip Halling / CC BY-SA 2.0');
  assert.equal(woolly.image.width, 24);
  assert.equal(woolly.image.height, 16);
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
  assert.match(warnings.join('\n'), /WARNING: --allow-missing-images/);
  assert.match(warnings.join('\n'), /highlodge-elf/);
  assert.match(warnings.join('\n'), /luminate-sandringham/);
  assert.match(warnings.join('\n'), /sealife-santa/);
  assert.equal(JSON.stringify(week).includes('upload.wikimedia.org'), false);

  for (const event of [...week.events, ...week.also_this_week]) {
    for (const date of event.dates) {
      assert.equal(date >= week.meta.week_start && date <= week.meta.week_end, true, event.id);
    }
  }

  assert.deepEqual(again.week, week);
});

test('keeps an explicit dates array and strips fields the loader must not publish', async () => {
  const normalised = readJson(path.join(root, 'src/data/weeks/2026-11-30.json'));
  const { week } = await importWeek(normalised);
  const again = await importWeek(week);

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
  const imported = await importWeek(earlier);
  assert.equal(imported.week.events[0].image.alt, earlier.events[0].image.alt);
  assert.equal(imported.week.events[0].image.src, earlier.events[0].image.src);
  assert.equal(imported.week.events[0].image.author, 'John Salmon');
  assert.equal(JSON.stringify(imported.week).includes('founder approval'), false);
  assert.equal(JSON.stringify(imported.week).includes('unsubscribe'), false);
  assertNoForbiddenKeys(imported.week);
  assert.deepEqual((await importWeek(imported.week)).week, imported.week);
});

test('published caveats drop research lines and keep visitor notes', async () => {
  const facts = [
    'Organiser (Sarah Cole, Mini Athletics Norwich) Eventbrite page, 4 Dec: doors 1.55pm, free parking, no refunds.',
    'Sales status on_sale, availability InStock, sales end 12 Dec 1pm.',
    'Under-6s must be accompanied on the track by an adult at all times.',
    'Re-checked 8 Dec: still InStock, lowPrice £3.96, page unchanged.',
    'Evidence: https://www.eventbrite.com/e/example',
  ].join(' ');
  const cleaned = cleanPublicCaveat(facts);
  assert.doesNotMatch(cleaned, /sales status|on_sale|instock|lowprice|highprice|page unchanged|re-checked|eventbrite\.com|verified/i);
  assert.match(cleaned, /Under-6s must be accompanied on the track by an adult at all times/);
  assert.match(cleaned, /free parking/);
  assert.equal(cleanPublicCaveat('Some performances sold out. Booking required.'), 'Some performances sold out. Booking required.');
  assert.equal(
    cleanPublicCaveat('On 29 Nov the zoo’s page said the new penguin habitat might not be open on the day you visit.'),
    'The new penguin habitat might not be open on the day you visit.',
  );
  assert.equal(
    cleanPublicCaveat('The organiser’s price line is ambiguous, so the price is not quoted here. Check the ticket when you book.'),
    'Check the ticket when you book.',
  );

  const { week } = await importWeek(
    botWeek([
      botEvent({
        id: 'panto',
        price: '£21–£27 (incl. £2 venue levy)',
        facts,
        public_note: 'Booking required.',
        sales_status: 'on_sale',
        availability: 'Sun 13 2pm sold out; other shows bookable',
      }),
    ]),
  );
  const event = week.events[0];
  assert.equal(event.caveat, 'Booking required.');
  assert.equal(event.price, '£21–£27 (incl. £2 venue levy)');
  assert.equal(event.price_tier, 'paid');
  assert.equal(event.price_band, '££');
  assert.equal(event.availability_status, 'on_sale');
  assert.equal(event.availability, 'Sun 13 2pm sold out; other shows bookable.');
  assert.equal(
    cleanPublicAvailability('General admission offer (official page 8 Dec: weekdays 2 Nov–18 Dec)'),
    'Runs weekdays 2 Nov–18 Dec.',
  );
  assert.equal(
    cleanPublicAvailability("Slot availability not shown on organiser page (8 Dec: page live, 'Book now', booking recommended)"),
    'Booking recommended.',
  );
  assert.equal(
    cleanPublicAvailability('Slots from 10am to 4pm were listed on the organiser’s page on 29 Nov. Live availability could not be checked.'),
    'Slots 10am–4pm; book ahead.',
  );
  assert.equal(
    cleanPublicCaveat('Start time differs between listings (10am vs 1pm), so aim for the afternoon.'),
    'Listings give different start times (10am or 1pm), so aim for the afternoon.',
  );
  assert.equal(cleanPublicAvailability('Booking recommended.'), 'Booking recommended.');
  assert.equal(cleanPublicAvailability('Runs weekdays 2 Nov–18 Dec.'), 'Runs weekdays 2 Nov–18 Dec.');
  assert.equal(JSON.stringify(event).includes('lowPrice'), false);
  assert.equal(JSON.stringify(event).includes('page unchanged'), false);
});

test('dated check notes are stripped from blurbs and descriptions', async () => {
  assert.equal(
    stripDatedCheckNotes('pre-book (both days bookable on 8 Dec).'),
    'pre-book (both days bookable).',
  );
  assert.equal(stripDatedCheckNotes('Spaces left (still available as of 29 Nov).'), 'Spaces left (still available).');
  assert.equal(stripDatedCheckNotes('Child (3–12) £20.'), 'Child (3–12) £20.');

  const featured = await importWeek(
    botWeek([
      botEvent({
        id: 'described',
        hook: '',
        description: 'Spaces left (still available as of 29 Nov).',
      }),
    ]),
  );
  assert.equal(featured.week.events[0].blurb, 'Spaces left (still available).');

  const extra = await importWeek(
    botWeek(
      [botEvent({ id: 'keep' })],
      {
        also_this_week: [
          botEvent({
            id: 'bressingham-christmas',
            hook: '',
            title: 'Christmas at Bressingham Steam Museum',
            town: 'Bressingham',
            text: 'Sat 12 & Sun 13 Dec; pre-book (both days bookable on 8 Dec).',
            price: '',
            age: '',
          }),
        ],
      },
    ),
  );
  assert.equal(extra.week.also_this_week[0].blurb, 'Sat 12 & Sun 13 Dec; pre-book (both days bookable).');
  assert.equal(
    cleanPublicCaveat("This month's theme isn't published – check on the day."),
    "This month's theme isn't published – check on the day.",
  );
});

test('published caveats and availability stay bracket-safe', () => {
  const files = fs.readdirSync(path.join(root, 'src/data/weeks')).filter((name) => name.endsWith('.json'));
  assert.ok(files.length > 0);
  for (const file of files) {
    const week = readJson(path.join(root, 'src/data/weeks', file));
    for (const event of [...(week.events || []), ...(week.also_this_week || [])]) {
      for (const field of ['caveat', 'availability']) {
        const value = typeof event[field] === 'string' ? event[field].trim() : '';
        if (!value) continue;
        let depth = 0;
        for (const ch of value) {
          if (ch === '(') depth += 1;
          if (ch === ')') depth -= 1;
          assert.ok(depth >= 0, `${file} ${event.id || event.name} ${field} closes a bracket too early`);
        }
        assert.equal(depth, 0, `${file} ${event.id || event.name} ${field} has an unclosed bracket`);
        assert.equal(/^[a-z]/.test(value), false, `${file} ${event.id || event.name} ${field} starts with a lowercase fragment: ${value}`);
      }
    }
  }
});

test('expands daily and weekend windows inside the issue week', async () => {
  const daily = await importWeek(
    botWeek([
      botEvent({
        id: 'daily',
        day: '2026-11-30',
        when: 'Daily until 4 Jan',
      }),
    ]),
  );
  assert.deepEqual(daily.week.events[0].dates, WEEK);

  const weekends = await importWeek(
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

  const span = await importWeek(
    botWeek([botEvent({ id: 'span', day: '2026-12-01', when: 'Open 5-6 Dec' })]),
  );
  assert.deepEqual(span.week.events[0].dates, ['2026-12-05', '2026-12-06']);

  const clipped = await importWeek(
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

  const priced = await importWeek(botWeek([botEvent({ price: '£4 entry', age: 'Ages 3–5' })]));
  assert.equal(priced.week.events[0].price_tier, 'under5');
  assert.equal(priced.week.events[0].age_min, 3);
  assert.equal(priced.week.events[0].age_max, 5);

  const renamed = await importWeek(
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

test('optional price, on-sale date, performer and organiser are not required', async () => {
  const imported = await importWeek(
    botWeek([
      botEvent({
        id: 'choir',
        title: 'Carols with a choir',
        price: 'From £20',
        price_from: '£12.50',
        on_sale_date: '2026-11-01',
        publish_date: '2026-11-02T09:00:00',
        performer: ['YourChoir', 'Town band'],
        organizer: 'Holkham',
      }),
      botEvent({
        id: 'ada',
        title: 'A show with Ada',
        day: '2026-12-04',
        performer: { name: 'Ada Lark', type: 'Person', url: 'https://example.com/ada' },
        validFrom: '2026-11-03T10:00',
      }),
      botEvent({ id: 'plain', title: 'Plain event', day: '2026-12-05' }),
    ]),
  );
  const choir = imported.week.events[0];
  assert.equal(choir.price_from, 12.5);
  assert.equal(choir.on_sale_date, '2026-11-01');
  assert.equal(choir.publish_date, '2026-11-02T09:00:00');
  assert.deepEqual(choir.performer, ['YourChoir', 'Town band']);
  assert.equal(choir.organiser, 'Holkham');
  assert.equal(Object.hasOwn(choir, 'validFrom'), false);
  const ada = imported.week.events[1];
  assert.deepEqual(ada.performer, { name: 'Ada Lark', type: 'Person', url: 'https://example.com/ada' });
  assert.equal(ada.validFrom, '2026-11-03T10:00:00');
  const plain = imported.week.events[2];
  assert.equal(Object.hasOwn(plain, 'price_from'), false);
  assert.equal(Object.hasOwn(plain, 'on_sale_date'), false);
  assert.equal(Object.hasOwn(plain, 'publish_date'), false);
  assert.equal(Object.hasOwn(plain, 'validFrom'), false);
  assert.equal(Object.hasOwn(plain, 'performer'), false);
  assert.equal(Object.hasOwn(plain, 'organiser'), false);

  const warned = await importWeek(
    botWeek([
      botEvent({
        id: 'bad',
        title: 'Bad optional fields',
        price_from: 'about a tenner',
        on_sale_date: 'next week',
        validFrom: 'soon',
        performer: [1, { name: 'Ada Lark', type: 'Robot', url: 'notaurl' }],
      }),
    ]),
  );
  const bad = warned.week.events[0];
  assert.equal(Object.hasOwn(bad, 'price_from'), false);
  assert.equal(Object.hasOwn(bad, 'on_sale_date'), false);
  assert.equal(Object.hasOwn(bad, 'validFrom'), false);
  assert.equal(bad.performer, 'Ada Lark');
  assert.equal(warned.warnings.some((warning) => warning.includes('price_from')), true);
  assert.equal(warned.warnings.some((warning) => warning.includes('on_sale_date')), true);
  assert.equal(warned.warnings.some((warning) => warning.includes('validFrom')), true);
  assert.equal(warned.warnings.some((warning) => warning.includes('performer')), true);
});

test('rejects invalid weeks and a founder name', async () => {
  await assert.rejects(importWeek(botWeek([])), /at least 1 event/);
  await assert.rejects(importWeek({ window: '2026-13-01..2026-13-07', subject: 'Test', events: [botEvent()] }), /not a real calendar date/);
  await assert.rejects(importWeek(botWeek([botEvent()], { window: '2026-12-06..2026-11-30' })), /before week_start/);
  await assert.rejects(importWeek(botWeek([botEvent({ title: '  ' })])), /missing a title/);
  await assert.rejects(importWeek(botWeek([botEvent({ town: '' })])), /missing a town/);
  await assert.rejects(importWeek(botWeek([botEvent({ price: '' })])), /missing a price/);
  await assert.rejects(importWeek(botWeek([botEvent({ age: '' })])), /missing an age/);
  await assert.rejects(importWeek(botWeek([botEvent({ url: 'javascript:alert(1)' })])), /invalid url/);
  await assert.rejects(importWeek(botWeek([botEvent({ title: 'A walk with James' })])), /founder name/);
  await assert.rejects(
    importWeek(botWeek([botEvent({ img: { url: 'https://example.com/a.jpg', alt: 'Hall', author: 'James Palmer' } })])),
    /founder name/,
  );

  const allowed = await importWeek(botWeek([botEvent({ title: 'A walk with James' })]), { allowName: true });
  assert.equal(allowed.week.events[0].name, 'A walk with James');
  assert.equal(allowed.warnings.some((warning) => warning.includes('--allow-name')), true);

  const jameson = await importWeek(botWeek([botEvent({ title: 'Jameson Hall crafts', town: 'Norwich' })]));
  assert.equal(jameson.week.events[0].name, 'Jameson Hall crafts');

  const stripped = await importWeek(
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
    await importWeek(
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

test('resolves lat/lng from the venue lookup and flags an unknown venue', async () => {
  const resolved = await importWeek(
    botWeek([botEvent({ town: 'Blickling, nr Aylsham', title: 'A day at Blickling Hall' })]),
  );
  assert.equal(resolved.week.events[0].lat, 52.8117);
  assert.equal(resolved.week.events[0].lng, 1.2318);
  assert.equal(
    resolved.warnings.some((warning) => warning.includes('venue is not in the lookup')),
    false,
  );

  const explicit = await importWeek(botWeek([botEvent({ lat: 52.5, lng: 1.2, town: 'Norwich' })]));
  assert.equal(explicit.week.events[0].lat, 52.5);
  assert.equal(explicit.week.events[0].lng, 1.2);

  const unknown = await importWeek(botWeek([botEvent({ id: 'lost', title: 'Lost trail', town: 'Atlantis' })]));
  assert.equal(unknown.week.events[0].lat, undefined);
  assert.match(
    unknown.warnings.join('\n'),
    /Lost trail[\s\S]*Atlantis[\s\S]*no coordinates and no area-hub mapping[\s\S]*src\/data\/areas\.ts/,
  );
  const pinned = await importWeek(
    botWeek([botEvent({ id: 'pinned', title: 'Pinned trail', town: 'Atlantis', lat: 52.5, lng: 1.2 })]),
  );
  assert.equal(pinned.week.events[0].lat, 52.5);
  assert.match(pinned.warnings.join('\n'), /Pinned trail[\s\S]*no area-hub mapping/);

  const bressingham = await importWeek(
    botWeek(
      [botEvent({ id: 'anchor', day: '2026-12-12', title: 'Anchor event', town: 'Norwich' })],
      {
        also_this_week: [
          botEvent({
            id: 'steam',
            title: 'Steam day at Bressingham',
            town: 'Bressingham',
            day: '2026-12-12',
            price: '',
            age: '',
          }),
        ],
      },
    ),
  );
  assert.equal(bressingham.week.also_this_week[0].lat, 52.3833);
  assert.equal(bressingham.week.also_this_week[0].lng, 1.05);

  await assert.rejects(
    importWeek(
      botWeek([botEvent({ id: 'anchor', title: 'Anchor event', town: 'Norwich' })], {
        also_this_week: [botEvent({ id: 'blank', title: 'A day out', town: '', area: '', place: '', venue: '' })],
      }),
    ),
    /also_this_week\[0\] \(A day out\) has no town/,
  );

  const fixture = await importWeek(readJson(fixturePath), { allowMissingImages: true });
  for (const event of [...fixture.week.events, ...fixture.week.also_this_week]) {
    assert.equal(typeof event.lat, 'number', event.name);
    assert.equal(typeof event.lng, 'number', event.name);
  }
});

test('requires a local image: valid photo, missing url, missing alt, failed download', async () => {
  const valid = await importWeek(
    botWeek([
      botEvent({
        id: 'picnic',
        image_url: 'https://example.com/picnic.png',
        image_alt: 'Children at a picnic on the green',
        image_credit: 'Photo: Ada Lovelace / CC BY 4.0',
      }),
    ]),
  );
  assert.equal(valid.week.events[0].image.src, '/event-images/picnic-2026-11-30.webp');
  assert.equal(valid.week.events[0].image.alt, 'Children at a picnic on the green');
  assert.equal(valid.week.events[0].image.credit, 'Photo: Ada Lovelace / CC BY 4.0');
  assert.equal(valid.week.events[0].image.width, 24);
  assert.equal(valid.week.events[0].image.height, 16);
  assert.equal(Object.hasOwn(valid.week.events[0].image, 'url'), false);
  assert.equal(valid.images[0].filename, 'picnic-2026-11-30.webp');
  assert.equal(valid.images[0].bytes.slice(0, 4).toString('ascii'), 'RIFF');
  assert.equal(JSON.stringify(valid.week).includes('example.com/picnic'), false);

  const kept = await importWeek(
    botWeek([
      botEvent({
        image_url: '',
        image_alt: '',
        image_credit: '',
        img: {
          url: 'https://example.com/hall.jpg',
          alt: 'The hall from the lawn',
          author: 'Ada Lovelace',
          licence: 'CC BY 4.0',
          licence_url: 'https://creativecommons.org/licenses/by/4.0',
          source_page: 'https://commons.wikimedia.org/wiki/File:Hall.jpg',
        },
      }),
    ]),
  );
  assert.equal(kept.week.events[0].image.alt, 'The hall from the lawn');
  assert.equal(kept.week.events[0].image.author, 'Ada Lovelace');
  assert.equal(kept.week.events[0].image.credit, 'Photo: Ada Lovelace / CC BY 4.0');
  assert.equal(Object.hasOwn(kept.week.events[0].image, 'url'), false);

  await assert.rejects(
    importWeek(botWeek([botEvent({ id: 'bare-trail', title: 'Bare trail', image_url: '', image_alt: '', image_credit: '' })])),
    /bare-trail[\s\S]*missing image_url/,
  );
  await assert.rejects(
    importWeek(botWeek([botEvent({ id: 'no-alt', title: 'No alt', image_alt: '' })])),
    /no-alt[\s\S]*missing image_alt/,
  );
  await assert.rejects(
    importWeek(botWeek([botEvent({ id: 'gone', title: 'Gone photo' })]), {
      fetchImage: async () => ({ ok: false, status: 404, contentType: 'text/plain', bytes: Buffer.from('missing') }),
    }),
    /gone[\s\S]*could not be downloaded/,
  );

  const skipped = await importWeek(
    botWeek([botEvent({ id: 'gap', title: 'Gap event', image_url: '', image_alt: '', image_credit: '' })]),
    { allowMissingImages: true },
  );
  assert.equal(skipped.week.events[0].image, undefined);
  assert.match(skipped.warnings.join('\n'), /WARNING: --allow-missing-images/);
  assert.match(skipped.warnings.join('\n'), /gap/);
});

test('dry-run of a week with missing images fails and does not write', () => {
  const weekFile = path.join(root, 'src/data/weeks/2026-11-30.json');
  const before = fs.readFileSync(weekFile);
  const result = runCli([fixturePath, '--dry-run']);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /missing image_url/);
  assert.match(result.stderr, /highlodge-elf/);
  assert.match(result.stderr, /luminate-sandringham/);
  assert.match(result.stderr, /sealife-santa/);
  assert.equal(fs.existsSync(path.join(root, 'src/data/weeks/from-dry-run.json')), false);
  assert.equal(fs.readFileSync(weekFile).equals(before), true);
});

function listen(png) {
  return new Promise((resolve) => {
    const server = createServer((req, res) => {
      if ((req.url || '').startsWith('/missing')) {
        res.statusCode = 404;
        res.end('missing');
        return;
      }
      res.statusCode = 200;
      res.setHeader('content-type', 'image/png');
      res.end(png);
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

test('the CLI writes a local WebP and exits non-zero on bad input', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'import-week-'));
  const server = await listen(tinyPng);
  const port = server.address().port;
  const photo = `http://127.0.0.1:${port}/photo.png`;
  const imageFile = path.join(root, 'public/event-images/cli-picnic-2026-11-30.webp');
  try {
    const out = path.join(dir, 'week.json');
    const payload = botWeek([
      botEvent({
        id: 'cli-picnic',
        title: 'CLI picnic',
        image_url: photo,
        image_alt: 'A picnic on the green',
        image_credit: 'Photo: Tester / CC BY 4.0',
      }),
    ]);
    const input = path.join(dir, 'events.json');
    fs.writeFileSync(input, JSON.stringify(payload));
    const written = await runCliAsync([input, '--out', out]);
    assert.equal(written.status, 0, written.stderr);
    assert.match(written.stdout, /Wrote /);
    const text = fs.readFileSync(out, 'utf8');
    assert.equal(text.endsWith('\n'), true);
    assert.equal(text.includes('\n  "meta"'), true);
    const parsed = JSON.parse(text);
    const imported = await importWeekRaw(payload);
    assert.deepEqual(parsed, imported.week);
    assert.equal(parsed.events[0].image.src, '/event-images/cli-picnic-2026-11-30.webp');
    assert.equal(parsed.events[0].image.alt, 'A picnic on the green');
    assert.equal(Object.hasOwn(parsed.events[0].image, 'url'), false);
    assert.equal(text.includes(photo), false);
    const saved = fs.readFileSync(imageFile);
    assert.equal(saved.slice(0, 4).toString('ascii'), 'RIFF');

    const missing = await runCliAsync([path.join(dir, 'missing.json')]);
    assert.notEqual(missing.status, 0);
    assert.match(missing.stderr, /File not found/);

    const bad = path.join(dir, 'bad.json');
    fs.writeFileSync(bad, '{');
    const invalid = await runCliAsync([bad]);
    assert.notEqual(invalid.status, 0);
    assert.match(invalid.stderr, /Could not parse JSON/);

    const named = path.join(dir, 'named.json');
    fs.writeFileSync(named, JSON.stringify(botWeek([botEvent({ title: 'Hello James', image_url: photo })])));
    const refused = await runCliAsync([named, '--out', path.join(dir, 'nope.json')]);
    assert.notEqual(refused.status, 0);
    assert.match(refused.stderr, /founder name/);
    assert.equal(fs.existsSync(path.join(dir, 'nope.json')), false);

    const allowed = await runCliAsync([named, '--allow-name', '--out', path.join(dir, 'yes.json')]);
    assert.equal(allowed.status, 0, allowed.stderr);
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'yes.json'), 'utf8')).events[0].name, 'Hello James');

    const noAlt = path.join(dir, 'no-alt.json');
    fs.writeFileSync(noAlt, JSON.stringify(botWeek([botEvent({ id: 'cli-no-alt', title: 'No alt', image_url: photo, image_alt: '' })])));
    const altResult = await runCliAsync([noAlt, '--out', path.join(dir, 'no-alt-out.json')]);
    assert.notEqual(altResult.status, 0);
    assert.match(altResult.stderr, /cli-no-alt[\s\S]*missing image_alt/);
    assert.equal(fs.existsSync(path.join(dir, 'no-alt-out.json')), false);

    const noImage = path.join(dir, 'no-image.json');
    fs.writeFileSync(
      noImage,
      JSON.stringify(botWeek([botEvent({ id: 'cli-no-image', title: 'No image', image_url: '', image_alt: '', image_credit: '' })])),
    );
    const imageResult = await runCliAsync([noImage, '--out', path.join(dir, 'no-image-out.json')]);
    assert.notEqual(imageResult.status, 0);
    assert.match(imageResult.stderr, /cli-no-image[\s\S]*missing image_url/);

    const failed = path.join(dir, 'failed.json');
    fs.writeFileSync(
      failed,
      JSON.stringify(botWeek([botEvent({ id: 'cli-failed', title: 'Failed download', image_url: `http://127.0.0.1:${port}/missing.png` })])),
    );
    const failedResult = await runCliAsync([failed, '--out', path.join(dir, 'failed-out.json')]);
    assert.notEqual(failedResult.status, 0);
    assert.match(failedResult.stderr, /cli-failed[\s\S]*could not be downloaded/);
    assert.equal(fs.existsSync(path.join(dir, 'failed-out.json')), false);
    assert.equal(fs.existsSync(path.join(root, 'public/event-images/cli-failed.webp')), false);
  } finally {
    server.close();
    fs.rmSync(imageFile, { force: true });
    fs.rmSync(path.join(root, 'public/event-images/cli-picnic-2026-11-30.webp'), { force: true });
    fs.rmSync(path.join(root, 'public/event-images/cli-picnic.webp'), { force: true });
    fs.rmSync(path.join(root, 'public/event-images/test-event-2026-11-30.webp'), { force: true });
    fs.rmSync(path.join(root, 'public/event-images/test-event.webp'), { force: true });
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('keys a Friday–Thursday issue by the Friday and keeps dates chronological', async () => {
  const imported = await importWeek({
    subject: 'First Thursday issue',
    preheader: 'Weekend first',
    events: [
      botEvent({ id: 'thu-club', day: '2026-12-17', title: 'Thursday club', when: 'Thu 17 Dec' }),
      botEvent({ id: 'sat-market', day: '2026-12-12', title: 'Saturday market', when: 'Sat 12 Dec' }),
      botEvent({ id: 'fri-lights', day: '2026-12-11', title: 'Friday lights', when: 'Fri 11 Dec' }),
    ],
  });
  assert.equal(imported.week.meta.week_start, '2026-12-11');
  assert.equal(imported.week.meta.week_end, '2026-12-17');
  assert.equal(Object.hasOwn(imported.week.meta, 'label'), false);
  assert.match(imported.warnings.join('\n'), /No window given; using Fri–Thu 2026-12-11 \.\. 2026-12-17/);
  assert.deepEqual(
    imported.week.events.map((event) => event.id),
    ['fri-lights', 'sat-market', 'thu-club'],
  );
  assert.deepEqual(imported.week.events[0].dates, ['2026-12-11']);
  assert.deepEqual(imported.week.events[1].dates, ['2026-12-12']);
  assert.deepEqual(imported.week.events[2].dates, ['2026-12-17']);

  const explicit = await importWeek(
    botWeek(
      [
        botEvent({
          id: 'mix',
          day: '2026-12-13',
          title: 'Weekend mix',
          when: 'Sun 13, Fri 11 and Sat 12 Dec',
        }),
      ],
      { window: '2026-12-11..2026-12-17', subject: 'Fri 11 to Thu 17' },
    ),
  );
  assert.equal(explicit.week.meta.week_start, '2026-12-11');
  assert.equal(explicit.week.meta.week_end, '2026-12-17');
  assert.deepEqual(explicit.week.events[0].dates, ['2026-12-11', '2026-12-12', '2026-12-13']);
  assert.equal(explicit.warnings.some((warning) => warning.includes('No window given')), false);

  const again = await importWeek(imported.week);
  assert.deepEqual(again.week, imported.week);
  assert.equal(again.warnings.some((warning) => warning.includes('No window given')), false);
});

test('keeps an explicit irregular window and label, and still accepts a Monday week', async () => {
  const festive = await importWeek(
    botWeek([botEvent({ id: 'festive', day: '2026-12-22', title: 'Festive trails', when: 'Tue 22 Dec' })], {
      window: '2026-12-22..2026-12-24',
      label: 'Festive issue',
      subject: 'Festive issue',
    }),
  );
  assert.equal(festive.week.meta.week_start, '2026-12-22');
  assert.equal(festive.week.meta.week_end, '2026-12-24');
  assert.equal(festive.week.meta.label, 'Festive issue');
  assert.deepEqual(festive.week.events[0].dates, ['2026-12-22']);
  assert.equal((await importWeek(festive.week)).week.meta.label, 'Festive issue');

  const fridayOnly = await importWeek({
    subject: 'Friday start only',
    meta: { week_start: '2026-12-11' },
    events: [botEvent({ id: 'fri', day: '2026-12-11', title: 'Friday start', when: 'Fri 11 Dec' })],
  });
  assert.equal(fridayOnly.week.meta.week_end, '2026-12-17');
  assert.match(fridayOnly.warnings.join('\n'), /Friday, so the week runs to Thursday 2026-12-17/);

  const mondayOnly = await importWeek({
    subject: 'Monday archive',
    meta: { week_start: '2026-11-30' },
    events: [botEvent({ id: 'mon', day: '2026-12-05', title: 'Saturday slot', when: 'Sat 5 Dec' })],
  });
  assert.equal(mondayOnly.week.meta.week_start, '2026-11-30');
  assert.equal(mondayOnly.week.meta.week_end, '2026-12-06');
  assert.match(mondayOnly.warnings.join('\n'), /Monday, so the week runs to Sunday 2026-12-06/);

  const archived = readJson(path.join(root, 'src/data/weeks/2026-11-30.json'));
  const kept = await importWeek(archived);
  assert.equal(kept.week.meta.week_start, '2026-11-30');
  assert.equal(kept.week.meta.week_end, '2026-12-06');
  assert.equal(Object.hasOwn(kept.week.meta, 'label'), false);
  assert.deepEqual(kept.week.events.map((event) => event.id), archived.events.map((event) => event.id));
});

test('research notes stay out of the published caveat and availability', () => {
  assert.equal(
    cleanPublicAvailability('Open service; no booking listed (rechecked 17 Dec)'),
    'Open service; no booking listed.',
  );
  assert.equal(
    cleanPublicAvailability(
      'DigiTickets calendars 17 Dec: Toddler Morning Fri 18 bookable; Christmas days Sat 19–Thu 24 all bookable (slot-level counts not shown)',
    ),
    'Toddler Morning Fri 18 bookable; Christmas days Sat 19–Thu 24 all bookable.',
  );
  assert.equal(
    cleanPublicAvailability(
      'Available on Ticketsolve 17 Dec (all other in-window Kids Go Free screenings sold out; no new dates released)',
    ),
    'Available. The other Kids Go Free screenings are sold out.',
  );
  assert.equal(
    cleanPublicAvailability("Listed with 'Book now' on the official events listing 17 Dec; slot availability not visible"),
    '',
  );
  assert.equal(cleanPublicAvailability('Limited, 12 of 20 spaces (17 Dec)'), 'Limited spaces.');
  assert.equal(
    cleanPublicAvailability(
      'Booking system 17 Dec: Sat 19 – 11am and 4.30pm full, other slots 11.15am–6pm available (some with 1–6 left)',
    ),
    'Sat 19 – 11am and 4.30pm full, other slots 11.15am–6pm available.',
  );
  assert.equal(
    cleanPublicCaveat('Event article URL could not be fetched (site returns 403 to the box), so the link is the official events listing.'),
    '',
  );
  assert.equal(
    cleanPublicCaveat("Price from the museum's own Facebook post (17 Nov): under-4s go free."),
    'Under-4s go free.',
  );
  assert.equal(cleanPublicCaveat('Duration not stated.'), '');
  assert.equal(cleanPublicCaveat("Status 'available'."), '');
});

test('quoted source text and phone numbers stay off the card', async () => {
  const source =
    "'Sunday 20th December 5pm Christmas Carol Service – Join us for our annual Town Christmas Carol Service, a glorious festival of lessons and carols.' Wymondham Abbey, Church Street, Wymondham NR18 0PH; 01953 605671. The Abbey does not take service offertories (donations welcome at giving stations).";
  const cleaned = cleanPublicCaveat(source);
  assert.equal(cleaned.includes('glorious festival'), false);
  assert.equal(cleaned.includes('605671'), false);
  assert.equal(cleaned.includes('offertories'), false);
  assert.equal(cleaned.includes('donations welcome'), false);
  assert.equal(extractPostalAddress(source), 'Wymondham Abbey, Church Street, Wymondham NR18 0PH');

  const { week } = await importWeek(
    botWeek([
      botEvent({
        id: 'abbey-carols',
        title: 'Town Christmas Carol Service, Wymondham Abbey',
        town: 'Wymondham',
        facts: source,
        hook: 'Sing along at the Abbey.',
      }),
    ]),
  );
  const event = week.events[0];
  assert.equal(event.place, 'Wymondham Abbey, Church Street, Wymondham NR18 0PH');
  assert.equal(event.caveat, undefined);
  assert.equal(JSON.stringify(event).includes('605671'), false);
  assert.equal(JSON.stringify(event).includes('glorious festival'), false);
  assert.equal(
    cleanPublicCaveat("'Saturday 19th December 3pm Children's Christingle – A happy, fun service in aid of the Children's Society.'"),
    '',
  );
  assert.equal(
    cleanPublicCaveat("Added 21 Dec at James's request for 2 more free events. Some clues are inside shops."),
    'Some clues are inside shops.',
  );
});

test('a featured event is kept and sorted ahead of an earlier day', async () => {
  const { week } = await importWeek(
    botWeek([
      botEvent({ id: 'friday-fair', day: '2026-12-04', title: 'Friday fair', when: 'Fri 4 Dec', featured: false }),
      botEvent({ id: 'sunday-carols', day: '2026-12-06', title: 'Sunday carols', when: 'Sun 6 Dec', featured: true, pick: true }),
      botEvent({ id: 'saturday-trail', day: '2026-12-05', title: 'Saturday trail', when: 'Sat 5 Dec' }),
    ]),
  );
  assert.deepEqual(
    week.events.map((event) => event.id),
    ['sunday-carols', 'friday-fair', 'saturday-trail'],
  );
  assert.equal(week.events[0].featured, true);
  assert.equal(week.events[0].pick, true);
  assert.equal(Object.hasOwn(week.events[1], 'featured'), false);
  assert.equal(Object.hasOwn(week.events[2], 'featured'), false);
  const again = await importWeek(week);
  assert.equal(again.week.events[0].id, 'sunday-carols');
  assert.equal(again.week.events[0].featured, true);
});
