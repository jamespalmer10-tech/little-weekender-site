import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  eventHasEnded,
  isCurrentListing,
  mergeIsoDates,
  nearestAreaFallback,
  omitRemovedEvents,
  parseLooseDates,
  removedEventIds,
  similarUpcoming,
  slugify,
  type SimilarEvent,
} from './published-events.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TODAY = '2026-12-15';

interface Occurrence {
  id: string;
  name: string;
  dates: string[];
  weekStart: string;
  weekEnd: string;
  list: 'events' | 'also_this_week';
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function loadWeekOccurrences(): Occurrence[] {
  const weeksDir = path.join(root, 'src/data/weeks');
  const rows: Occurrence[] = [];
  for (const file of readdirSync(weeksDir).filter((name) => name.endsWith('.json'))) {
    const week = JSON.parse(readFileSync(path.join(weeksDir, file), 'utf8')) as {
      meta?: { week_start?: string; week_end?: string };
      events?: unknown[];
      also_this_week?: unknown[];
    };
    const weekStart = text(week.meta?.week_start);
    const weekEnd = text(week.meta?.week_end);
    const year = Number(weekStart.slice(0, 4));
    const month = Number(weekStart.slice(5, 7));
    for (const list of ['events', 'also_this_week'] as const) {
      for (const item of week[list] ?? []) {
        if (!item || typeof item !== 'object') continue;
        const row = item as Record<string, unknown>;
        const name = text(row.name);
        let dates = Array.isArray(row.dates) ? row.dates.filter((date): date is string => typeof date === 'string') : [];
        if (dates.length === 0) dates = parseLooseDates(`${text(row.when_label)} ${name}`, year, month);
        rows.push({
          id: text(row.id) || slugify(name),
          name,
          dates,
          weekStart,
          weekEnd,
          list,
        });
      }
    }
  }
  return rows;
}

function nextIsoDate(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1));
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

function loadRemoved(): Set<string> {
  const rows = JSON.parse(readFileSync(path.join(root, 'src/data/removed-events.json'), 'utf8')) as { id?: string }[];
  return removedEventIds(rows);
}

function loadRetained(): { id: string; name: string; dates: string[] }[] {
  const rows = JSON.parse(readFileSync(path.join(root, 'src/data/retained-events.json'), 'utf8')) as unknown[];
  return rows.filter((item): item is Record<string, unknown> => !!item && typeof item === 'object').map((row) => ({
    id: text(row.id) || slugify(text(row.name)),
    name: text(row.name),
    dates: Array.isArray(row.dates) ? row.dates.filter((date): date is string => typeof date === 'string') : [],
  }));
}

function publishedDates(occurrences: readonly Occurrence[], retained: readonly { id: string; dates: string[] }[]): Map<string, string[]> {
  const byId = new Map<string, string[]>();
  for (const row of occurrences) {
    byId.set(row.id, mergeIsoDates(byId.get(row.id) ?? [], row.dates));
  }
  for (const row of retained) {
    byId.set(row.id, mergeIsoDates(byId.get(row.id) ?? [], row.dates));
  }
  return byId;
}

test('a date today is still current, and the day after the last date has ended', () => {
  assert.equal(eventHasEnded(['2026-12-15'], '2026-12-15'), false);
  assert.equal(eventHasEnded(['2026-12-13', '2026-12-15'], '2026-12-15'), false);
  assert.equal(eventHasEnded(['2026-12-12', '2026-12-13'], '2026-12-15'), true);
  assert.equal(eventHasEnded([], '2026-12-15'), false);
  assert.equal(isCurrentListing(['2026-12-15'], '2026-12-15'), true);
  assert.equal(isCurrentListing(['2026-12-13'], '2026-12-15'), false);
  assert.equal(isCurrentListing([], '2026-12-15', '2026-12-14'), false);
  assert.equal(isCurrentListing([], '2026-12-15', '2026-12-17'), true);
  assert.equal(isCurrentListing([], '2026-12-15'), true);
  assert.deepEqual(mergeIsoDates(['2026-12-13'], ['2026-12-12', '2026-12-16']), ['2026-12-12', '2026-12-13', '2026-12-16']);
});

test('similar events stay in the same area, hub or type, and the hub is the fallback', () => {
  const ended: SimilarEvent = {
    id: 'wells',
    name: 'Wells',
    hub: 'north-norfolk',
    area_slug: 'wells-next-the-sea',
    town: 'Wells-next-the-Sea',
    tags: ['festive', 'outdoor'],
    dates: ['2026-12-13'],
  };
  const upcoming: SimilarEvent[] = [
    { id: 'wells', name: 'Wells again', hub: 'north-norfolk', area_slug: 'wells-next-the-sea', town: 'Wells-next-the-Sea', tags: ['outdoor'], dates: ['2026-12-20'] },
    { id: 'holt', name: 'Holt trail', hub: 'north-norfolk', area_slug: 'holt', town: 'Holt', tags: ['outdoor'], dates: ['2026-12-19'] },
    { id: 'cromer', name: 'Cromer lights', hub: 'north-norfolk', area_slug: 'cromer', town: 'Cromer', tags: ['festive'], dates: ['2026-12-18'] },
    { id: 'norwich-festive', name: 'Norwich market', hub: 'norwich', area_slug: 'norwich', town: 'Norwich', tags: ['festive'], dates: ['2026-12-16'] },
    { id: 'yarmouth', name: 'Sea Life', hub: 'great-yarmouth-east-coast', area_slug: 'great-yarmouth', town: 'Great Yarmouth', tags: ['indoor'], dates: ['2026-12-16'] },
    { id: 'extra-1', name: 'A', hub: 'north-norfolk', area_slug: 'holt', town: 'Holt', tags: [], dates: ['2026-12-21'] },
    { id: 'extra-2', name: 'B', hub: 'north-norfolk', area_slug: 'holt', town: 'Holt', tags: [], dates: ['2026-12-22'] },
    { id: 'extra-3', name: 'C', hub: 'north-norfolk', area_slug: 'holt', town: 'Holt', tags: [], dates: ['2026-12-23'] },
    { id: 'extra-4', name: 'D', hub: 'north-norfolk', area_slug: 'holt', town: 'Holt', tags: [], dates: ['2026-12-24'] },
  ];
  const few = upcoming.filter((event) => event.id === 'holt' || event.id === 'cromer' || event.id === 'norwich-festive' || event.id === 'yarmouth');
  const picked = similarUpcoming(ended, few);
  assert.deepEqual(picked.map((event) => event.id), ['cromer', 'holt', 'norwich-festive']);
  const capped = similarUpcoming(ended, upcoming);
  assert.equal(capped.length, 6);
  assert.equal(capped.some((event) => event.id === 'yarmouth'), false);
  assert.equal(capped.some((event) => event.id === 'wells'), false);
  assert.equal(capped[0]?.hub, 'north-norfolk');

  const hubs = [
    { slug: 'north-norfolk', name: 'North Norfolk', href: '/areas/north-norfolk/' },
    { slug: 'south-norfolk', name: 'South Norfolk', href: null },
  ];
  const guides = [
    {
      name: 'Things to do in Wymondham with kids',
      href: '/guides/things-to-do-in-wymondham-with-kids',
      hub: 'south-norfolk',
      town: 'Wymondham',
    },
  ];
  assert.deepEqual(nearestAreaFallback({ hub: 'north-norfolk', town: 'Wells-next-the-Sea' }, hubs, guides), {
    href: '/areas/north-norfolk/',
    label: 'Family days out in North Norfolk',
  });
  assert.equal(nearestAreaFallback({ hub: 'south-norfolk', town: 'Wymondham' }, hubs, guides).href, guides[0]?.href);
  assert.deepEqual(nearestAreaFallback({ hub: 'west-norfolk', town: "King's Lynn" }, hubs, guides), {
    href: '/areas/',
    label: 'Browse areas of Norfolk',
  });
});

test('15 Dec 2026 keeps ended events off current lists and on the published set', () => {
  const removed = loadRemoved();
  const occurrences = loadWeekOccurrences().filter((row) => !removed.has(row.id));
  const retained = loadRetained().filter((row) => !removed.has(row.id));
  const dates = publishedDates(occurrences, retained);
  const ended = new Set([...dates].filter(([, eventDates]) => eventHasEnded(eventDates, TODAY)).map(([id]) => id));
  const listed = new Set(
    occurrences.filter((row) => isCurrentListing(row.dates, TODAY, row.weekEnd)).map((row) => row.id),
  );
  const homeWeek = occurrences.filter((row) => row.weekStart <= TODAY && TODAY <= row.weekEnd);
  assert.ok(homeWeek.some((row) => row.weekStart === '2026-12-11'));
  const homepage = new Set(
    homeWeek.filter((row) => row.list === 'events' && isCurrentListing(row.dates, TODAY)).map((row) => row.id),
  );

  const mustEnd = [
    'wells-christmas-tide',
    'sealife-santa',
    'luminate-sandringham',
    'banham-wonderland',
    'blickling-woolly',
    'pensthorpe-pole',
    'mini-athletics-santa-fun-run',
    'holkham-christmas-market',
    'eaton-park-tunnel-of-lights',
    'cnam-santa',
    'lynn-museum-medieval-christmas',
    'sheringham-lantern-parade',
    'fairhaven-lights-walk',
    'hunstanton-switch-on',
    'highlodge-elf',
    'holkham-carols',
    'mon-father-christmas',
    'norwich-castle-family-saturday',
    'blicklings-woolly-winter-adventure-first-late-openings',
    'more-town-switch-ons',
  ];
  for (const id of mustEnd) assert.equal(ended.has(id), true, `${id} should be an ended page`);
  for (const id of ended) assert.equal(listed.has(id), false, `${id} is ended and still listed`);
  for (const id of ended) assert.equal(homepage.has(id), false, `${id} is ended and still on the homepage`);

  for (const id of ['banham-wild-tots', 'christkindl-norwich-market', 'klce-sleeping-beauty']) {
    assert.equal(ended.has(id), false, id);
    assert.equal(listed.has(id), true, id);
    assert.equal(homepage.has(id), true, id);
  }

  // These run again in a later issue, so the page is not ended on 15 Dec.
  // That later week's own dates are still in the future, and the 11 Dec homepage does not list them.
  for (const id of ['bressingham-christmas', 'fairhaven-lights', 'garage-my-first-panto', 'sealife-elf-on-the-shelf']) {
    assert.equal(ended.has(id), false, id);
    assert.equal(listed.has(id), true, id);
    assert.equal(homepage.has(id), false, id);
  }

  assert.equal(dates.has('snow-queen-norwich-playhouse'), true);
  assert.equal(ended.has('snow-queen-norwich-playhouse'), false);
  assert.equal(listed.has('snow-queen-norwich-playhouse'), false);
  assert.equal(homepage.has('snow-queen-norwich-playhouse'), false);

  assert.equal(ended.size, mustEnd.length);
  assert.equal(dates.size, mustEnd.length + 25);
  for (const row of occurrences) assert.equal(dates.has(row.id), true, row.id);
});

test('daily additions stay off the festive issue and keep upcoming listings', () => {
  const daily = JSON.parse(readFileSync(path.join(root, 'src/data/daily-events.json'), 'utf8')) as {
    id?: string;
    name?: string;
    dates?: string[];
    image?: { src?: string; alt?: string; credit?: string };
    url?: string;
  }[];
  assert.equal(daily.length, 22);
  const ids = daily.map((event) => event.id);
  assert.deepEqual(ids, [
    'museum-of-norwich-make-room-for-christmas',
    'time-and-tide-wheelie-sparkly-winter',
    'hippodrome-christmas-spectacular',
    'norwich-puppet-theatre-hansel-and-gretel',
    'gorleston-pavilion-sleeping-beauty',
    'sheringham-little-theatre-sleeping-beauty',
    'diss-corn-hall-aladdin',
    'nnr-mince-pie-specials',
    'oxburgh-back-home-for-christmas',
    'maddermarket-box-of-delights',
    'cromer-new-years-day-fireworks',
    'sainsbury-centre-big-sunday',
    'fakenham-library-family-fun-saturdays',
    'sainsbury-centre-mini-studio',
    'swaffham-wizard-of-oz-pantomime',
    'wwt-welney-swan-feed',
    'aylsham-library-childrens-craft-club',
    'wymondham-yfc-robin-hood-pantomime',
    'winter-wonderland-norwich',
    'hickling-wildlife-watch-raptor-roost',
    'hunstanton-library-storytime-colouring',
    'earlham-library-art-and-games',
  ]);

  const festive = JSON.parse(readFileSync(path.join(root, 'src/data/weeks/2026-12-23.json'), 'utf8')) as {
    events?: { id?: string; featured?: boolean }[];
  };
  const festiveIds = new Set((festive.events ?? []).map((event) => event.id));
  assert.equal(festiveIds.has('bressingham-christmas'), true);
  assert.equal((festive.events ?? []).some((event) => event.featured === true && event.id === 'bressingham-christmas'), true);
  for (const id of ids) {
    assert.equal(festiveIds.has(id), false, `${id} should stay out of the festive issue`);
  }

  const today = '2026-12-22';
  for (const event of daily) {
    const dates = event.dates ?? [];
    assert.equal(isCurrentListing(dates, today), true, event.id);
    assert.equal(eventHasEnded(dates, today), false, event.id);
    const last = dates[dates.length - 1] ?? '';
    assert.equal(eventHasEnded(dates, last), false, event.id);
    const endedOn = last ? nextIsoDate(last) : '';
    assert.ok(endedOn, `${event.id} last date ${last}`);
    assert.equal(eventHasEnded(dates, endedOn), true, event.id);
    assert.equal(isCurrentListing(dates, endedOn), false, event.id);
    assert.match(event.image?.src ?? '', /^\/event-images\/[a-z0-9-]+\.webp$/);
    assert.ok(event.image?.alt);
    assert.ok(event.image?.credit);
    assert.equal(existsSync(path.join(root, 'public', (event.image?.src ?? '').replace(/^\//, ''))), true);
    assert.match(event.url ?? '', /^https:\/\//);
    assert.equal(/facebook/i.test(JSON.stringify(event)), false);
    assert.equal(/\b(?:0\d{2,4}\s?\d{3,4}\s?\d{3,4})\b/.test(JSON.stringify(event)), false);
  }
});

test('archive issue previews stay within 155 characters', () => {
  const weeksDir = path.join(root, 'src/data/weeks');
  for (const file of readdirSync(weeksDir).filter((name) => name.endsWith('.json'))) {
    const week = JSON.parse(readFileSync(path.join(weeksDir, file), 'utf8')) as { meta?: { preview?: string } };
    const preview = (week.meta?.preview ?? '').trim();
    if (!preview) continue;
    assert.ok(preview.length <= 155, `${file} preview is ${preview.length}: ${preview}`);
  }
});

test('a removed event stays out when a later week lists it again', () => {
  const removed = removedEventIds([{ id: 'snow-queen-norwich-playhouse' }]);
  const week = omitRemovedEvents(
    [
      { id: 'snow-queen-norwich-playhouse', name: 'The Snow Queen, Norwich Playhouse' },
      { id: 'eaton-park-tunnel-of-lights', name: 'Tunnel of Lights, Eaton Park Miniature Railway' },
    ],
    removed,
  );
  assert.deepEqual(
    week.map((event) => event.id),
    ['eaton-park-tunnel-of-lights'],
  );
});

test('the ended Snow Queen page is retained, and High Lodge dates stay current', () => {
  const removedFile = JSON.parse(readFileSync(path.join(root, 'src/data/removed-events.json'), 'utf8')) as unknown[];
  assert.deepEqual(removedFile, []);

  const retained = JSON.parse(readFileSync(path.join(root, 'src/data/retained-events.json'), 'utf8')) as {
    id?: string;
    dates?: string[];
    place?: string;
    url?: string;
    ages?: string;
    image?: { src?: string; alt?: string; credit?: string };
  }[];
  const snowQueen = retained.find((event) => event.id === 'snow-queen-norwich-playhouse');
  assert.ok(snowQueen);
  assert.deepEqual(snowQueen?.dates, [
    '2026-12-10',
    '2026-12-11',
    '2026-12-12',
    '2026-12-13',
    '2026-12-14',
    '2026-12-15',
    '2026-12-16',
    '2026-12-17',
    '2026-12-18',
    '2026-12-19',
    '2026-12-20',
  ]);
  assert.match(snowQueen?.place ?? '', /42–58 St George's St, Norwich NR3 1AB/);
  assert.equal(snowQueen?.url, 'https://norwichtheatre.org/whats-on/the-snow-queen/');
  assert.match(snowQueen?.ages ?? '', /5\+/);
  assert.equal(snowQueen?.image?.src, '/event-images/snow-queen-norwich-playhouse.webp');
  assert.ok(snowQueen?.image?.alt);
  assert.ok(snowQueen?.image?.credit);
  assert.equal(existsSync(path.join(root, 'public/event-images/snow-queen-norwich-playhouse.webp')), true);
  assert.equal(eventHasEnded(snowQueen?.dates ?? [], '2026-12-23'), true);
  assert.equal(isCurrentListing(snowQueen?.dates ?? [], '2026-12-23'), false);

  const toml = readFileSync(path.join(root, 'netlify.toml'), 'utf8');
  assert.equal(toml.includes('snow-queen-norwich-playhouse'), false);

  const week = JSON.parse(readFileSync(path.join(root, 'src/data/weeks/2026-12-18.json'), 'utf8')) as {
    also_this_week?: {
      id?: string;
      dates?: string[];
      times?: string;
      when_label?: string;
      tags?: string[];
    }[];
  };
  const elf = (week.also_this_week ?? []).find((event) => event.id === 'high-lodge-elf-trail');
  assert.ok(elf);
  const dates = elf?.dates ?? [];
  assert.equal(dates[0], '2026-11-28');
  assert.equal(dates.at(-1), '2027-01-03');
  assert.equal(dates.includes('2026-12-25'), false);
  assert.equal(dates.includes('2026-12-23'), true);
  assert.equal(dates.includes('2026-12-26'), true);
  assert.equal(eventHasEnded(dates, '2026-12-23'), false);
  assert.equal(isCurrentListing(dates, '2026-12-23'), true);
  assert.equal(eventHasEnded(dates, '2027-01-03'), false);
  assert.equal(eventHasEnded(dates, '2027-01-04'), true);
  assert.match(elf?.when_label ?? '', /Christmas Day/);
  assert.match(elf?.times ?? '', /9am–4pm/);
  assert.equal((elf?.tags ?? []).some((tag) => /mon 21/i.test(tag)), false);
  assert.equal((elf?.tags ?? []).includes('outdoor'), true);
});

test('Fairhaven lights and Holkham candlelight end after 23 Dec and stay published', () => {
  const week = JSON.parse(readFileSync(path.join(root, 'src/data/weeks/2026-12-23.json'), 'utf8')) as {
    events?: { id?: string; dates?: string[] }[];
  };
  for (const id of ['fairhaven-lights', 'holkham-candlelight']) {
    const event = (week.events ?? []).find((row) => row.id === id);
    assert.ok(event, id);
    assert.deepEqual(event?.dates, ['2026-12-23']);
    assert.equal(eventHasEnded(event?.dates ?? [], '2026-12-23'), false, id);
    assert.equal(isCurrentListing(event?.dates ?? [], '2026-12-23'), true, id);
    assert.equal(eventHasEnded(event?.dates ?? [], '2026-12-24'), true, id);
    assert.equal(isCurrentListing(event?.dates ?? [], '2026-12-24'), false, id);
  }
});

test('Bressingham Christmas and Wymondham crib service end after 24 Dec and stay published', () => {
  const week = JSON.parse(readFileSync(path.join(root, 'src/data/weeks/2026-12-23.json'), 'utf8')) as {
    events?: { id?: string; dates?: string[] }[];
  };
  const bressingham = (week.events ?? []).find((row) => row.id === 'bressingham-christmas');
  const crib = (week.events ?? []).find((row) => row.id === 'wymondham-abbey-crib-service');
  assert.ok(bressingham);
  assert.ok(crib);
  assert.deepEqual(bressingham?.dates, ['2026-12-23', '2026-12-24']);
  assert.deepEqual(crib?.dates, ['2026-12-24']);
  for (const event of [bressingham, crib]) {
    const dates = event?.dates ?? [];
    assert.equal(eventHasEnded(dates, '2026-12-24'), false, event?.id);
    assert.equal(isCurrentListing(dates, '2026-12-24'), true, event?.id);
    assert.equal(eventHasEnded(dates, '2026-12-25'), true, event?.id);
    assert.equal(isCurrentListing(dates, '2026-12-25'), false, event?.id);
  }
});

test('Oxburgh Back Home for Christmas and Maddermarket Box of Delights stay current through 3 Jan', () => {
  const daily = JSON.parse(readFileSync(path.join(root, 'src/data/daily-events.json'), 'utf8')) as {
    id?: string;
    dates?: string[];
  }[];
  const oxburgh = daily.find((event) => event.id === 'oxburgh-back-home-for-christmas');
  const maddermarket = daily.find((event) => event.id === 'maddermarket-box-of-delights');
  assert.ok(oxburgh);
  assert.ok(maddermarket);
  assert.deepEqual(oxburgh?.dates, [
    '2026-12-27',
    '2026-12-28',
    '2026-12-29',
    '2026-12-30',
    '2026-12-31',
    '2027-01-01',
    '2027-01-02',
    '2027-01-03',
  ]);
  assert.deepEqual(maddermarket?.dates, [
    '2026-12-27',
    '2026-12-28',
    '2026-12-29',
    '2026-12-30',
    '2026-12-31',
    '2027-01-02',
    '2027-01-03',
  ]);
  assert.equal(maddermarket?.dates?.includes('2027-01-01'), false);
  for (const event of [oxburgh, maddermarket]) {
    const dates = event?.dates ?? [];
    assert.equal(isCurrentListing(dates, '2026-12-27'), true, event?.id);
    assert.equal(eventHasEnded(dates, '2026-12-27'), false, event?.id);
    assert.equal(isCurrentListing(dates, '2027-01-03'), true, event?.id);
    assert.equal(eventHasEnded(dates, '2027-01-03'), false, event?.id);
    assert.equal(eventHasEnded(dates, '2027-01-04'), true, event?.id);
    assert.equal(isCurrentListing(dates, '2027-01-04'), false, event?.id);
  }
});

test('Cromer New Year\'s Day Fireworks and Sainsbury Centre Big Sunday stay current on their dates', () => {
  const daily = JSON.parse(readFileSync(path.join(root, 'src/data/daily-events.json'), 'utf8')) as {
    id?: string;
    dates?: string[];
    price?: string;
    url?: string;
    blurb?: string;
    caveat?: string;
  }[];
  const cromer = daily.find((event) => event.id === 'cromer-new-years-day-fireworks');
  const sainsbury = daily.find((event) => event.id === 'sainsbury-centre-big-sunday');
  assert.ok(cromer);
  assert.ok(sainsbury);
  assert.deepEqual(cromer?.dates, ['2027-01-01']);
  assert.deepEqual(sainsbury?.dates, ['2027-01-03']);
  assert.equal(cromer?.price, 'Check when you book');
  assert.equal(/^free\b/i.test(cromer?.price ?? ''), false);
  assert.match(sainsbury?.price ?? '', /^Free\b/);
  assert.equal(cromer?.url, 'https://www.cromer-tc.gov.uk/council_events/new-years-day-fireworks-2027/');
  assert.equal(sainsbury?.url, 'https://sainsburymuseum.com/whats-on/big-sunday/');
  assert.equal(/\bjames\b/i.test(`${sainsbury?.blurb ?? ''} ${sainsbury?.caveat ?? ''}`), false);
  for (const event of [cromer, sainsbury]) {
    const dates = event?.dates ?? [];
    const last = dates[dates.length - 1] ?? '';
    assert.equal(isCurrentListing(dates, '2026-12-28'), true, event?.id);
    assert.equal(eventHasEnded(dates, last), false, event?.id);
    assert.equal(eventHasEnded(dates, '2027-01-04'), true, event?.id);
    assert.equal(isCurrentListing(dates, '2027-01-04'), false, event?.id);
  }
  assert.equal(eventHasEnded(cromer?.dates ?? [], '2027-01-01'), false);
  assert.equal(eventHasEnded(cromer?.dates ?? [], '2027-01-02'), true);
});

test('Fakenham Library Family Fun Saturdays and Sainsbury Centre Mini Studio stay current on their dates', () => {
  const daily = JSON.parse(readFileSync(path.join(root, 'src/data/daily-events.json'), 'utf8')) as {
    id?: string;
    dates?: string[];
    price?: string;
    url?: string;
    blurb?: string;
    caveat?: string;
    ages?: string;
  }[];
  const fakenham = daily.find((event) => event.id === 'fakenham-library-family-fun-saturdays');
  const miniStudio = daily.find((event) => event.id === 'sainsbury-centre-mini-studio');
  assert.ok(fakenham);
  assert.ok(miniStudio);
  assert.deepEqual(fakenham?.dates, ['2027-01-02', '2027-01-09', '2027-01-16', '2027-01-23']);
  assert.equal(fakenham?.dates?.includes('2027-01-03'), false);
  assert.equal(fakenham?.dates?.includes('2027-01-08'), false);
  assert.deepEqual(miniStudio?.dates, ['2027-01-19']);
  assert.match(fakenham?.price ?? '', /^Free\b/);
  assert.match(miniStudio?.price ?? '', /£10/);
  assert.equal(
    fakenham?.url,
    'https://norfolk.spydus.co.uk/cgi-bin/spydus.exe/ENQ/WPAC/EVSESENQ?SETLVL=&RNI=6882718',
  );
  assert.equal(miniStudio?.url, 'https://sainsburymuseum.com/whats-on/mini-studio-workshop/');
  assert.equal(/\bjames\b/i.test(`${fakenham?.blurb ?? ''} ${fakenham?.caveat ?? ''} ${miniStudio?.blurb ?? ''} ${miniStudio?.caveat ?? ''}`), false);
  assert.equal(/verity|newman|rose feather/i.test(`${miniStudio?.blurb ?? ''} ${miniStudio?.caveat ?? ''}`), false);
  assert.match(miniStudio?.ages ?? '', /0–5/);
  for (const event of [fakenham, miniStudio]) {
    const dates = event?.dates ?? [];
    const last = dates[dates.length - 1] ?? '';
    assert.equal(isCurrentListing(dates, '2026-12-29'), true, event?.id);
    assert.equal(eventHasEnded(dates, last), false, event?.id);
    const endedOn = last ? nextIsoDate(last) : '';
    assert.ok(endedOn, `${event?.id} last date ${last}`);
    assert.equal(eventHasEnded(dates, endedOn), true, event?.id);
    assert.equal(isCurrentListing(dates, endedOn), false, event?.id);
  }
  assert.equal(isCurrentListing(fakenham?.dates ?? [], '2027-01-03'), true);
  assert.equal(eventHasEnded(miniStudio?.dates ?? [], '2027-01-19'), false);
  assert.equal(eventHasEnded(miniStudio?.dates ?? [], '2027-01-20'), true);
});

test('Swaffham Wizard of Oz panto and WWT Welney swan feed stay current on their dates', () => {
  const daily = JSON.parse(readFileSync(path.join(root, 'src/data/daily-events.json'), 'utf8')) as {
    id?: string;
    dates?: string[];
    price?: string;
    price_from?: number;
    url?: string;
    blurb?: string;
    caveat?: string;
    ages?: string;
    performer?: string;
    place?: string;
  }[];
  const panto = daily.find((event) => event.id === 'swaffham-wizard-of-oz-pantomime');
  const swan = daily.find((event) => event.id === 'wwt-welney-swan-feed');
  assert.ok(panto);
  assert.ok(swan);
  assert.deepEqual(panto?.dates, ['2027-01-10']);
  assert.equal(swan?.dates?.[0], '2026-12-31');
  assert.equal(swan?.dates?.at(-1), '2027-02-28');
  assert.equal(swan?.dates?.length, 60);
  assert.equal(swan?.dates?.includes('2026-12-30'), false);
  assert.equal(swan?.dates?.includes('2027-03-01'), false);
  assert.equal(panto?.price_from, 10.84);
  assert.equal(swan?.price_from, 3.85);
  assert.match(panto?.price ?? '', /£10\.84/);
  assert.match(swan?.price ?? '', /£3\.85/);
  assert.equal(panto?.url, 'https://www.swaffhamtowncouncil.gov.uk/council_events/the-wonderful-wizard-of-oz/');
  assert.equal(swan?.url, 'https://www.wwt.org.uk/wetland-centres/welney/whats-on/events/swan-feed-3-30pm');
  assert.equal(panto?.performer, 'Magical Story Elves');
  assert.match(panto?.place ?? '', /Swaffham/);
  assert.match(swan?.place ?? '', /Welney/);
  assert.equal(
    /\bjames\b/i.test(`${panto?.blurb ?? ''} ${panto?.caveat ?? ''} ${swan?.blurb ?? ''} ${swan?.caveat ?? ''}`),
    false,
  );
  assert.match(panto?.ages ?? '', /adult/i);
  assert.match(swan?.ages ?? '', /All ages/);
  for (const event of [panto, swan]) {
    const dates = event?.dates ?? [];
    const last = dates[dates.length - 1] ?? '';
    assert.equal(isCurrentListing(dates, '2026-12-30'), true, event?.id);
    assert.equal(eventHasEnded(dates, last), false, event?.id);
    const endedOn = last ? nextIsoDate(last) : '';
    assert.ok(endedOn, `${event?.id} last date ${last}`);
    assert.equal(eventHasEnded(dates, endedOn), true, event?.id);
    assert.equal(isCurrentListing(dates, endedOn), false, event?.id);
  }
  assert.equal(eventHasEnded(panto?.dates ?? [], '2027-01-10'), false);
  assert.equal(eventHasEnded(panto?.dates ?? [], '2027-01-11'), true);
  assert.equal(isCurrentListing(swan?.dates ?? [], '2027-01-03'), true);
});

test('Holkham Twixmas and Millennium Library panto storytime end after 30 Dec and stay published', () => {
  const week = JSON.parse(readFileSync(path.join(root, 'src/data/weeks/2026-12-23.json'), 'utf8')) as {
    events?: { id?: string; dates?: string[] }[];
  };
  const twixmas = (week.events ?? []).find((row) => row.id === 'holkham-twixmas');
  const storytime = (week.events ?? []).find((row) => row.id === 'millennium-library-panto-storytime');
  assert.ok(twixmas);
  assert.ok(storytime);
  assert.deepEqual(twixmas?.dates, ['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30']);
  assert.deepEqual(storytime?.dates, ['2026-12-30']);
  for (const event of [twixmas, storytime]) {
    const dates = event?.dates ?? [];
    assert.equal(eventHasEnded(dates, '2026-12-30'), false, event?.id);
    assert.equal(isCurrentListing(dates, '2026-12-30'), true, event?.id);
    assert.equal(eventHasEnded(dates, '2026-12-31'), true, event?.id);
    assert.equal(isCurrentListing(dates, '2026-12-31'), false, event?.id);
  }

  const daily = JSON.parse(readFileSync(path.join(root, 'src/data/daily-events.json'), 'utf8')) as {
    id?: string;
    dates?: string[];
  }[];
  const hansel = daily.find((event) => event.id === 'norwich-puppet-theatre-hansel-and-gretel');
  assert.ok(hansel);
  assert.equal(hansel?.dates?.at(-1), '2026-12-31');
  assert.equal(eventHasEnded(hansel?.dates ?? [], '2026-12-31'), false);
  assert.equal(isCurrentListing(hansel?.dates ?? [], '2026-12-31'), true);
  assert.equal(eventHasEnded(hansel?.dates ?? [], '2027-01-01'), true);
  assert.equal(isCurrentListing(hansel?.dates ?? [], '2027-01-01'), false);
});

test('Aylsham Library Children\'s Craft Club and Wymondham Robin Hood panto stay current on their dates', () => {
  const daily = JSON.parse(readFileSync(path.join(root, 'src/data/daily-events.json'), 'utf8')) as {
    id?: string;
    dates?: string[];
    price?: string;
    price_from?: number;
    url?: string;
    blurb?: string;
    caveat?: string;
    ages?: string;
    place?: string;
  }[];
  const craft = daily.find((event) => event.id === 'aylsham-library-childrens-craft-club');
  const panto = daily.find((event) => event.id === 'wymondham-yfc-robin-hood-pantomime');
  assert.ok(craft);
  assert.ok(panto);
  assert.deepEqual(craft?.dates, ['2027-01-02', '2027-01-09', '2027-01-16', '2027-01-23']);
  assert.equal(craft?.dates?.includes('2027-01-03'), false);
  assert.equal(craft?.dates?.includes('2027-01-08'), false);
  assert.equal(craft?.dates?.includes('2027-01-30'), false);
  assert.deepEqual(panto?.dates, ['2027-01-13', '2027-01-14', '2027-01-15', '2027-01-16']);
  assert.equal(panto?.dates?.includes('2027-01-17'), false);
  assert.match(craft?.price ?? '', /^Free\b/);
  assert.equal(panto?.price_from, 7.55);
  assert.match(panto?.price ?? '', /£7\.55/);
  assert.match(panto?.price ?? '', /£13\.48/);
  assert.equal(
    craft?.url,
    'https://norfolk.spydus.co.uk/cgi-bin/spydus.exe/ENQ/WPAC/EVSESENQ?SETLVL=&RNI=6441547',
  );
  assert.equal(
    panto?.url,
    'https://www.ticketsource.com/wymondham-young-farmers-club/robin-hood-2027-wymondham-yfc/e-kkjdlq',
  );
  assert.match(craft?.place ?? '', /Aylsham Library/);
  assert.match(panto?.place ?? '', /Wymondham Central Hall/);
  assert.equal(
    /\bjames\b/i.test(`${craft?.blurb ?? ''} ${craft?.caveat ?? ''} ${panto?.blurb ?? ''} ${panto?.caveat ?? ''}`),
    false,
  );
  assert.equal(/under-?5s? go free/i.test(`${panto?.blurb ?? ''} ${panto?.caveat ?? ''} ${panto?.price ?? ''}`), false);
  assert.match(craft?.ages ?? '', /under 8/i);
  assert.match(panto?.ages ?? '', /Family community panto/);
  for (const event of [craft, panto]) {
    const dates = event?.dates ?? [];
    const last = dates[dates.length - 1] ?? '';
    assert.equal(isCurrentListing(dates, '2026-12-31'), true, event?.id);
    assert.equal(eventHasEnded(dates, last), false, event?.id);
    const endedOn = last ? nextIsoDate(last) : '';
    assert.ok(endedOn, `${event?.id} last date ${last}`);
    assert.equal(eventHasEnded(dates, endedOn), true, event?.id);
    assert.equal(isCurrentListing(dates, endedOn), false, event?.id);
  }
  assert.equal(isCurrentListing(craft?.dates ?? [], '2027-01-03'), true);
  assert.equal(eventHasEnded(craft?.dates ?? [], '2027-01-23'), false);
  assert.equal(eventHasEnded(craft?.dates ?? [], '2027-01-24'), true);
  assert.equal(isCurrentListing(panto?.dates ?? [], '2027-01-15'), true);
  assert.equal(eventHasEnded(panto?.dates ?? [], '2027-01-16'), false);
  assert.equal(eventHasEnded(panto?.dates ?? [], '2027-01-17'), true);
});

test('Hansel and Gretel ends after 31 Dec, and Cromer fireworks stay current on 1 Jan', () => {
  const daily = JSON.parse(readFileSync(path.join(root, 'src/data/daily-events.json'), 'utf8')) as {
    id?: string;
    dates?: string[];
  }[];
  const hansel = daily.find((event) => event.id === 'norwich-puppet-theatre-hansel-and-gretel');
  const cromer = daily.find((event) => event.id === 'cromer-new-years-day-fireworks');
  assert.ok(hansel);
  assert.ok(cromer);
  assert.equal(hansel?.dates?.at(-1), '2026-12-31');
  assert.equal(eventHasEnded(hansel?.dates ?? [], '2026-12-31'), false);
  assert.equal(isCurrentListing(hansel?.dates ?? [], '2026-12-31'), true);
  assert.equal(eventHasEnded(hansel?.dates ?? [], '2027-01-01'), true);
  assert.equal(isCurrentListing(hansel?.dates ?? [], '2027-01-01'), false);
  assert.deepEqual(cromer?.dates, ['2027-01-01']);
  assert.equal(eventHasEnded(cromer?.dates ?? [], '2027-01-01'), false);
  assert.equal(isCurrentListing(cromer?.dates ?? [], '2027-01-01'), true);
  assert.equal(eventHasEnded(cromer?.dates ?? [], '2027-01-02'), true);
});

test('Winter Wonderland Norwich and Hickling Raptor Roost Walk stay current on their dates', () => {
  const daily = JSON.parse(readFileSync(path.join(root, 'src/data/daily-events.json'), 'utf8')) as {
    id?: string;
    dates?: string[];
    price?: string;
    price_from?: number;
    price_tier?: string;
    url?: string;
    blurb?: string;
    caveat?: string;
    ages?: string;
    place?: string;
    image?: { src?: string; alt?: string; credit?: string };
  }[];
  const wonderland = daily.find((event) => event.id === 'winter-wonderland-norwich');
  const hickling = daily.find((event) => event.id === 'hickling-wildlife-watch-raptor-roost');
  assert.ok(wonderland);
  assert.ok(hickling);
  assert.deepEqual(wonderland?.dates, ['2027-01-01', '2027-01-02', '2027-01-03']);
  assert.equal(wonderland?.dates?.includes('2027-01-01'), true);
  assert.equal(wonderland?.dates?.includes('2027-01-04'), false);
  assert.deepEqual(hickling?.dates, ['2027-01-09']);
  assert.equal(hickling?.dates?.includes('2027-01-02'), false);
  assert.equal(hickling?.dates?.includes('2027-01-03'), false);
  assert.match(wonderland?.price ?? '', /^Free\b/);
  assert.equal(wonderland?.price_tier, 'free');
  assert.equal(hickling?.price_from, 5.73);
  assert.equal(hickling?.price, "Children's tickets from £5.73 online.");
  assert.match(hickling?.caveat ?? '', /One adult per paying child goes free/);
  assert.match(hickling?.caveat ?? '', /£5/);
  assert.equal(wonderland?.url, 'https://winterwonderlandnorwich.com/');
  assert.equal(
    hickling?.url,
    'https://www.norfolkwildlifetrust.org.uk/events/2027-01-09-wildlife-watch-nature-journals-and-raptor-roost-family-event',
  );
  assert.match(wonderland?.place ?? '', /Norfolk Showground/);
  assert.match(hickling?.place ?? '', /Hickling Broad/);
  assert.equal(
    /\bjames\b/i.test(
      `${wonderland?.blurb ?? ''} ${wonderland?.caveat ?? ''} ${hickling?.blurb ?? ''} ${hickling?.caveat ?? ''}`,
    ),
    false,
  );
  assert.match(wonderland?.ages ?? '', /All ages/);
  assert.match(hickling?.ages ?? '', /adult/i);
  assert.equal(
    wonderland?.image?.src,
    '/event-images/winter-wonderland-norwich-2027-01-01.webp',
  );
  assert.equal(
    hickling?.image?.src,
    '/event-images/hickling-wildlife-watch-raptor-roost-2027-01-01.webp',
  );
  assert.equal(
    wonderland?.image?.alt,
    'The glass-fronted Exhibition Hall and Reception building at Norfolk Showground',
  );
  assert.equal(
    hickling?.image?.alt,
    'A female marsh harrier in flight with wings outstretched, the bird of prey families may see at Hickling',
  );
  for (const event of [wonderland, hickling]) {
    const dates = event?.dates ?? [];
    const last = dates[dates.length - 1] ?? '';
    assert.equal(isCurrentListing(dates, '2027-01-01'), true, event?.id);
    assert.equal(eventHasEnded(dates, last), false, event?.id);
    const endedOn = last ? nextIsoDate(last) : '';
    assert.ok(endedOn, `${event?.id} last date ${last}`);
    assert.equal(eventHasEnded(dates, endedOn), true, event?.id);
    assert.equal(isCurrentListing(dates, endedOn), false, event?.id);
  }
  assert.equal(isCurrentListing(wonderland?.dates ?? [], '2027-01-03'), true);
  assert.equal(eventHasEnded(wonderland?.dates ?? [], '2027-01-03'), false);
  assert.equal(eventHasEnded(wonderland?.dates ?? [], '2027-01-04'), true);
  assert.equal(isCurrentListing(hickling?.dates ?? [], '2027-01-09'), true);
  assert.equal(eventHasEnded(hickling?.dates ?? [], '2027-01-09'), false);
  assert.equal(eventHasEnded(hickling?.dates ?? [], '2027-01-10'), true);
});

test('Cromer fireworks and Garage My First Panto end after 1 Jan, and Make Room stays current on 2 Jan', () => {
  const daily = JSON.parse(readFileSync(path.join(root, 'src/data/daily-events.json'), 'utf8')) as {
    id?: string;
    dates?: string[];
  }[];
  const week = JSON.parse(readFileSync(path.join(root, 'src/data/weeks/2026-12-23.json'), 'utf8')) as {
    events?: { id?: string; dates?: string[] }[];
  };
  const cromer = daily.find((event) => event.id === 'cromer-new-years-day-fireworks');
  const makeRoom = daily.find((event) => event.id === 'museum-of-norwich-make-room-for-christmas');
  const garage = (week.events ?? []).find((row) => row.id === 'garage-my-first-panto');
  assert.ok(cromer);
  assert.ok(makeRoom);
  assert.ok(garage);
  assert.deepEqual(cromer?.dates, ['2027-01-01']);
  assert.equal(garage?.dates?.at(-1), '2027-01-01');
  assert.equal(makeRoom?.dates?.at(-1), '2027-01-02');
  assert.equal(eventHasEnded(cromer?.dates ?? [], '2027-01-01'), false);
  assert.equal(isCurrentListing(cromer?.dates ?? [], '2027-01-01'), true);
  assert.equal(eventHasEnded(cromer?.dates ?? [], '2027-01-02'), true);
  assert.equal(isCurrentListing(cromer?.dates ?? [], '2027-01-02'), false);
  assert.equal(eventHasEnded(garage?.dates ?? [], '2027-01-01'), false);
  assert.equal(isCurrentListing(garage?.dates ?? [], '2027-01-01'), true);
  assert.equal(eventHasEnded(garage?.dates ?? [], '2027-01-02'), true);
  assert.equal(isCurrentListing(garage?.dates ?? [], '2027-01-02'), false);
  assert.equal(eventHasEnded(makeRoom?.dates ?? [], '2027-01-02'), false);
  assert.equal(isCurrentListing(makeRoom?.dates ?? [], '2027-01-02'), true);
  assert.equal(eventHasEnded(makeRoom?.dates ?? [], '2027-01-03'), true);
});

test('Hunstanton Storytime and Earlham Art & Games stay current on their Saturday dates', () => {
  const daily = JSON.parse(readFileSync(path.join(root, 'src/data/daily-events.json'), 'utf8')) as {
    id?: string;
    dates?: string[];
    price?: string;
    price_tier?: string;
    url?: string;
    blurb?: string;
    caveat?: string;
    ages?: string;
    place?: string;
    image?: { src?: string; alt?: string; credit?: string };
  }[];
  const hunstanton = daily.find((event) => event.id === 'hunstanton-library-storytime-colouring');
  const earlham = daily.find((event) => event.id === 'earlham-library-art-and-games');
  assert.ok(hunstanton);
  assert.ok(earlham);
  assert.deepEqual(hunstanton?.dates, ['2027-01-02', '2027-01-09', '2027-01-16', '2027-01-23']);
  assert.deepEqual(earlham?.dates, ['2027-01-02', '2027-01-09', '2027-01-16', '2027-01-23']);
  assert.equal(hunstanton?.dates?.includes('2027-01-03'), false);
  assert.equal(earlham?.dates?.includes('2027-01-03'), false);
  assert.match(hunstanton?.price ?? '', /^Free\b/);
  assert.match(earlham?.price ?? '', /^Free\b/);
  assert.equal(hunstanton?.price_tier, 'free');
  assert.equal(earlham?.price_tier, 'free');
  assert.equal(
    hunstanton?.url,
    'https://norfolk.spydus.co.uk/cgi-bin/spydus.exe/ENQ/WPAC/EVSESENQ?SETLVL=&RNI=6791077',
  );
  assert.equal(
    earlham?.url,
    'https://norfolk.spydus.co.uk/cgi-bin/spydus.exe/ENQ/WPAC/EVSESENQ?SETLVL=&RNI=6520162',
  );
  assert.match(hunstanton?.place ?? '', /Hunstanton Library/);
  assert.match(earlham?.place ?? '', /Earlham Library/);
  assert.match(hunstanton?.ages ?? '', /under-8s/i);
  assert.match(earlham?.ages ?? '', /All ages/);
  assert.equal(
    hunstanton?.blurb,
    'Settle in for stories read aloud by library staff, then let the children do some colouring at Hunstanton Library. The free Saturday afternoon sessions are for children up to 10, and no registration is needed. Children under 8 need to come with an adult.',
  );
  assert.equal(
    earlham?.blurb,
    "Spend a Saturday morning colouring, crafting or playing games together at Earlham Library in Norwich. These free sessions are open to all ages, so just drop in any time between 11am and 1pm without booking. The library is wheelchair accessible, and there's free parking behind it.",
  );
  assert.equal(
    /\bjames\b/i.test(
      `${hunstanton?.blurb ?? ''} ${hunstanton?.caveat ?? ''} ${earlham?.blurb ?? ''} ${earlham?.caveat ?? ''}`,
    ),
    false,
  );
  assert.equal(
    hunstanton?.image?.src,
    '/event-images/hunstanton-library-storytime-colouring-2027-01-02.webp',
  );
  assert.equal(earlham?.image?.src, '/event-images/earlham-library-art-and-games-2027-01-02.webp');
  assert.equal(
    hunstanton?.image?.alt,
    'Families on the sunny green in Hunstanton in front of the stone Golden Lion Hotel',
  );
  assert.equal(
    earlham?.image?.alt,
    'Earlham Library, a brick building with a white gable and blue double doors, seen at dusk behind a bare tree',
  );
  for (const event of [hunstanton, earlham]) {
    const dates = event?.dates ?? [];
    const last = dates[dates.length - 1] ?? '';
    assert.equal(isCurrentListing(dates, '2027-01-02'), true, event?.id);
    assert.equal(eventHasEnded(dates, last), false, event?.id);
    const endedOn = last ? nextIsoDate(last) : '';
    assert.ok(endedOn, `${event?.id} last date ${last}`);
    assert.equal(eventHasEnded(dates, endedOn), true, event?.id);
    assert.equal(isCurrentListing(dates, endedOn), false, event?.id);
  }
  assert.equal(isCurrentListing(hunstanton?.dates ?? [], '2027-01-03'), true);
  assert.equal(eventHasEnded(hunstanton?.dates ?? [], '2027-01-23'), false);
  assert.equal(eventHasEnded(hunstanton?.dates ?? [], '2027-01-24'), true);
});
