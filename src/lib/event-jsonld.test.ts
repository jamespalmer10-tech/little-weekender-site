import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { withUtm } from './externalLinks.ts';
import {
  buildEventJsonLd,
  eventIsCurrent,
  eventJsonLdProblems,
  eventsLinkedInText,
  londonCalendarDate,
  numericOfferPrice,
  publicPrice,
  readOptionalEventFields,
  schemaAvailability,
  type EventJsonLd,
  type EventJsonLdSource,
} from './event-jsonld.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const weeksDir = path.join(root, 'src/data/weeks');

interface RawEvent extends EventJsonLdSource {
  id: string;
}

function loadEvents(): RawEvent[] {
  const events: RawEvent[] = [];
  for (const file of readdirSync(weeksDir).filter((name) => name.endsWith('.json'))) {
    const week = JSON.parse(readFileSync(path.join(weeksDir, file), 'utf8')) as {
      events?: unknown[];
      also_this_week?: unknown[];
    };
    for (const list of [week.events ?? [], week.also_this_week ?? []]) {
      for (const item of list) {
        if (!item || typeof item !== 'object') continue;
        events.push(sourceFrom(item as Record<string, unknown>));
      }
    }
  }
  return events;
}

function sourceFrom(raw: Record<string, unknown>): RawEvent {
  const optional = readOptionalEventFields(raw).fields;
  const image = raw.image && typeof raw.image === 'object' ? (raw.image as { src?: unknown }) : null;
  return {
    id: text(raw.id) || text(raw.name) || 'event',
    name: text(raw.name),
    dates: Array.isArray(raw.dates) ? raw.dates.filter((date): date is string => typeof date === 'string') : [],
    when_label: text(raw.when_label),
    times: text(raw.times),
    place: text(raw.place),
    area: text(raw.area),
    price: text(raw.price),
    price_band: text(raw.price_band),
    price_from: optional.price_from,
    on_sale_date: optional.on_sale_date,
    publish_date: optional.publish_date,
    validFrom: optional.validFrom,
    performer: optional.performer,
    organiser: optional.organiser,
    blurb: text(raw.blurb),
    caveat: text(raw.caveat),
    url: text(raw.url),
    availability: text(raw.availability),
    availability_status: text(raw.availability_status),
    image: image && typeof image.src === 'string' ? { src: image.src } : null,
  };
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

const IN_STOCK = 'https://schema.org/InStock';
const SOLD_OUT = 'https://schema.org/SoldOut';

function built(event: EventJsonLdSource, campaign = 'events', today?: string): EventJsonLd {
  const node = buildEventJsonLd(event, { site: 'https://littleweekender.co.uk', campaign, today });
  assert.ok(node, `${event.id} should produce Event JSON-LD`);
  return node;
}

const events = loadEvents();
const byId = new Map(events.map((event) => [event.id, event]));

function eventById(id: string): RawEvent {
  const event = byId.get(id);
  assert.ok(event, id);
  return event;
}

test('every dated event JSON-LD has an end date, a place, and a GBP offer', () => {
  const dated = events.filter((event) => event.dates.length > 0);
  assert.ok(dated.length > 0);
  const today = londonCalendarDate();
  let price = 0;
  let endDate = 0;
  let validFrom = 0;
  let performer = 0;
  let inStock = 0;
  for (const event of dated) {
    const node = built(event, 'events', today);
    const problems = eventJsonLdProblems(node, event.id, 'events', today);
    assert.deepEqual(problems, [], problems.join('\n'));
    assert.equal(node.startDate.slice(0, 10), [...event.dates].sort()[0]);
    assert.equal(node.endDate.slice(0, 10), [...event.dates].sort().at(-1));
    assert.equal(node.startDate.includes('T'), node.endDate.includes('T'));
    assert.equal(node.offers.priceCurrency, 'GBP');
    assert.equal(node.offers.url, withUtm(event.url ?? '', 'events'));
    assert.equal('validFrom' in node.offers, Boolean(event.validFrom || event.on_sale_date || event.publish_date));
    const soldOut =
      schemaAvailability(event.availability_status) === SOLD_OUT || schemaAvailability(event.availability) === SOLD_OUT;
    if (soldOut) assert.equal(node.offers.availability, SOLD_OUT);
    else if (eventIsCurrent(event, today)) {
      assert.equal(node.offers.availability, IN_STOCK);
      inStock += 1;
    } else assert.equal(node.offers.availability, undefined);
    assert.equal(node.performer, undefined);
    assert.equal(node.organizer['@type'], 'Organization');
    assert.ok(node.organizer.name.trim(), `${event.id} organizer name`);
    assert.equal(node.organizer.url, node.offers.url);
    assert.equal(node.location.address['@type'], 'PostalAddress');
    assert.equal(node.location.address.addressCountry, 'GB');
    assert.equal(node.location.address.addressRegion, 'Norfolk');
    if (eventIsCurrent(event, today)) assert.equal(node.eventStatus, 'https://schema.org/EventScheduled');
    else assert.equal(node.eventStatus, undefined);
    assert.equal(node.eventAttendanceMode, 'https://schema.org/OfflineEventAttendanceMode');
    if (node.image) {
      assert.match(node.image[0] ?? '', /^https:\/\/littleweekender\.co\.uk\/event-images\/.+\.webp$/);
    }
    endDate += 1;
    if (typeof node.offers.price === 'number') price += 1;
    if (node.offers.validFrom) validFrom += 1;
    if (node.performer) performer += 1;
  }
  const undated = events.filter((event) => event.dates.length === 0);
  for (const event of undated) {
    assert.equal(buildEventJsonLd(event, { site: 'https://littleweekender.co.uk', campaign: 'events' }), null);
  }
  assert.equal(endDate, dated.length);
  assert.equal(validFrom, 0);
  assert.equal(performer, 0);
  assert.ok(inStock > 0, 'at least one upcoming event should be InStock');
  assert.equal(price, 46);
  assert.equal(dated.length, 50);
  assert.equal(undated.length, 2);
});

test('prices come only from a free tier or a real amount in the price field', () => {
  const priceOf = (id: string) => built(eventById(id)).offers.price;
  assert.equal(priceOf('highlodge-elf'), 0);
  assert.equal(numericOfferPrice(eventById('highlodge-elf')), 0);
  assert.equal(priceOf('holkham-carols'), 0);
  assert.equal(priceOf('sheringham-lantern-parade'), 0);
  assert.equal(priceOf('hunstanton-switch-on'), 0);
  assert.equal(priceOf('pensthorpe-pole'), 17.95);
  assert.equal(priceOf('mon-father-christmas'), 10);
  assert.equal(priceOf('luminate-sandringham'), 15.95);
  assert.equal(priceOf('fairhaven-lights-walk'), 5.95);
  assert.equal(priceOf('norwich-castle-family-saturday'), 13.05);
  assert.equal(priceOf('sealife-elf-on-the-shelf'), 16);
  assert.equal(priceOf('blickling-woolly'), undefined);
  assert.equal(priceOf('banham-wonderland'), undefined);
  assert.equal(priceOf('sealife-santa'), undefined);
  assert.equal(built(eventById('highlodge-elf')).isAccessibleForFree, true);
  assert.equal(built(eventById('blickling-woolly')).isAccessibleForFree, false);
});

test('ended events omit eventStatus and keep the published dates', () => {
  for (const id of ['wells-christmas-tide', 'sealife-santa'] as const) {
    const event = eventById(id);
    const node = built(event, 'events', '2026-12-17');
    const last = [...event.dates].sort().at(-1) ?? '';
    assert.ok(last < '2026-12-15', id);
    assert.equal(node.eventStatus, undefined);
    assert.equal(node.endDate.slice(0, 10), last);
    assert.equal(node.startDate.slice(0, 10), [...event.dates].sort()[0]);
    assert.equal(node.offers.availability, undefined);
    assert.deepEqual(eventJsonLdProblems(node, id, 'events', '2026-12-17'), []);
  }
});

test('endDate is the last listed date, and a time is added only when one range covers it', () => {
  const blickling = built(eventById('blickling-woolly'));
  assert.equal(blickling.startDate, '2026-11-30');
  assert.equal(blickling.endDate, '2026-12-06');

  const elf = built(eventById('highlodge-elf'));
  assert.equal(elf.startDate, '2026-11-30T09:00:00');
  assert.equal(elf.endDate, '2026-12-06T16:00:00');

  const carols = built(eventById('holkham-carols'));
  assert.equal(carols.startDate, '2026-12-03T17:00:00');
  assert.equal(carols.endDate, '2026-12-03T18:00:00');

  const museum = built(eventById('mon-father-christmas'));
  assert.equal(museum.startDate, '2026-12-05T10:00:00');
  assert.equal(museum.endDate, '2026-12-06T16:00:00');

  const pole = built(eventById('pensthorpe-pole'));
  assert.equal(pole.startDate, '2026-12-05');
  assert.equal(pole.endDate, '2026-12-06');

  const hunstanton = built(eventById('hunstanton-switch-on'));
  assert.equal(hunstanton.startDate, '2026-11-29');
  assert.equal(hunstanton.endDate, '2026-11-29');

  assert.equal(eventIsCurrent(eventById('holkham-carols'), '2026-12-05'), false);
  assert.equal(eventIsCurrent(eventById('blickling-woolly'), '2026-12-05'), true);
  assert.equal(eventIsCurrent(eventById('holkham-carols'), '2026-12-03'), true);
});

test('a venue town becomes the PostalAddress locality and the organizer', () => {
  const eaton = built(eventById('eaton-park-tunnel-of-lights'));
  assert.equal(eaton.location.name, 'Eaton Park Miniature Railway');
  assert.equal(eaton.location.address.addressLocality, 'Norwich');
  assert.equal(eaton.organizer.name, 'Eaton Park Miniature Railway');

  const blickling = built(eventById('blickling-woolly'));
  assert.equal(blickling.location.address.addressLocality, 'Aylsham');
  assert.equal(blickling.organizer.name, 'Blickling Hall');
});

test('a price range ignores amounts in parenthetical notes', () => {
  const parsed = publicPrice('£21–£27 (incl. £2 venue levy)');
  assert.equal(parsed.price, null);
  assert.equal(parsed.lowPrice, 21);
  assert.equal(parsed.highPrice, 27);
  assert.equal(numericOfferPrice({ price: '£21–£27 (incl. £2 venue levy)' }), 21);

  const node = built({
    id: 'klce-sleeping-beauty',
    name: 'Sleeping Beauty',
    dates: ['2026-12-14'],
    price: '£21–£27 (incl. £2 venue levy)',
    url: 'https://www.kingslynncornexchange.co.uk/theatre/whats-on/childrens/sleeping-beauty/',
  });
  assert.equal(node.offers['@type'], 'AggregateOffer');
  assert.equal(node.offers.lowPrice, 21);
  assert.equal(node.offers.highPrice, 27);
  assert.equal(node.offers.price, undefined);
  assert.equal(publicPrice('Child £10.50, adult £17.50 (babies in arms free)').price, 10.5);
  assert.equal(publicPrice('Tickets from £3.96 (Eventbrite)').price, 3.96);
});

test('sold out is only a structured whole-event status', () => {
  const base = {
    id: 'garage-my-first-panto',
    name: 'My First Panto',
    dates: ['2026-12-11'],
    price: 'Child £10.50, adult £17.50',
    url: 'https://www.thegarage.org.uk/shows/my-first-panto-goldilocks-and-the-three-little-bears/',
  };
  const partials = [
    'Sun 13 11.15am and 2pm sold out; other performances bookable',
    'Free street event; grotto sessions selling out: Sat 6.50pm and 7.40pm were sold out; Sat 8.30pm still bookable',
    'Wed 16 and Thu 17 Dec 1pm bookable on 8 Dec; Sun 20 sold out',
  ];
  const upcoming = '2026-12-01';
  const past = '2026-12-20';
  for (const availability of partials) {
    assert.equal(built({ ...base, availability }, 'events', upcoming).offers.availability, IN_STOCK, availability);
    assert.equal(built({ ...base, availability }, 'events', past).offers.availability, undefined, availability);
  }
  assert.equal(built({ ...base, availability: 'SoldOut' }, 'events', upcoming).offers.availability, SOLD_OUT);
  assert.equal(built({ ...base, availability: 'SoldOut' }, 'events', past).offers.availability, SOLD_OUT);
  assert.equal(
    built({ ...base, availability_status: 'on_sale', availability: 'Sun 20 sold out' }, 'events', upcoming).offers.availability,
    IN_STOCK,
  );
  assert.equal(
    built({ ...base, availability_status: 'on_sale', availability: 'Sun 20 sold out' }, 'events', past).offers.availability,
    undefined,
  );
  assert.equal(built({ ...base, availability: 'InStock' }, 'events', upcoming).offers.availability, IN_STOCK);
  assert.equal(built({ ...base, availability: 'InStock' }, 'events', past).offers.availability, undefined);
  assert.equal(built(base, 'events', upcoming).offers.availability, IN_STOCK);
  assert.equal(built(base, 'events', past).offers.availability, undefined);
});

test('performer, organiser and validFrom are emitted only from stored fields', () => {
  const carols = eventById('holkham-carols');
  assert.match(`${carols.blurb} ${carols.caveat}`, /YourChoir/);
  assert.equal(built(carols).performer, undefined);

  const supplied = built({
    ...carols,
    performer: ['YourChoir'],
    organiser: 'Holkham',
    on_sale_date: '2026-11-01',
    publish_date: '2026-10-01',
  });
  assert.deepEqual(supplied.performer, { '@type': 'PerformingGroup', name: 'YourChoir' });
  assert.deepEqual(supplied.organizer, {
    '@type': 'Organization',
    name: 'Holkham',
    url: supplied.offers.url,
  });
  assert.equal(supplied.offers.validFrom, '2026-11-01');
  assert.equal(supplied.offers.price, 0);

  const priced = built({
    ...eventById('pensthorpe-pole'),
    price_from: 12,
    publish_date: '2026-11-20T09:30:00',
    performer: [eventById('pensthorpe-pole').place ?? '', 'Father Christmas'],
  });
  assert.equal(priced.offers.price, 12);
  assert.equal(priced.offers.validFrom, '2026-11-20T09:30:00');
  assert.deepEqual(priced.performer, { '@type': 'PerformingGroup', name: 'Father Christmas' });
  assert.equal(priced.organizer['@type'], 'Organization');
  assert.ok(priced.organizer.name.trim());

  const checked = { ...eventById('banham-wonderland'), verified_on: '2026-11-29' };
  assert.equal(built(checked).offers.validFrom, undefined);

  const person = built(
    {
      id: 'ada-show',
      name: 'A show with Ada',
      dates: ['2026-12-20'],
      price: '£8',
      place: 'The Garage',
      url: 'https://example.com/ada-show',
      performer: { name: 'Ada Lark', type: 'Person', url: 'https://example.com/ada' },
      validFrom: '2026-12-01T09:00',
    },
    'events',
    '2026-12-17',
  );
  assert.deepEqual(person.performer, {
    '@type': 'Person',
    name: 'Ada Lark',
    url: withUtm('https://example.com/ada', 'events'),
  });
  assert.equal(person.offers.validFrom, '2026-12-01T09:00:00');
  assert.equal(person.offers.availability, IN_STOCK);

  const group = built(
    {
      id: 'band-show',
      name: 'A band night',
      dates: ['2026-12-20'],
      price: '£8',
      place: 'The Garage',
      performer: { name: 'Town band', type: 'PerformingGroup' },
    },
    'events',
    '2026-12-17',
  );
  assert.deepEqual(group.performer, { '@type': 'PerformingGroup', name: 'Town band' });
  assert.equal(group.offers.validFrom, undefined);
  assert.equal(group.performer && 'url' in group.performer ? group.performer.url : undefined, undefined);

  const venueNamed = built(
    {
      id: 'venue-show',
      name: 'Open day',
      dates: ['2026-12-20'],
      price: 'Free',
      place: 'Holt Hall',
      performer: 'Holt Hall',
    },
    'events',
    '2026-12-17',
  );
  assert.equal(venueNamed.performer, undefined);

  const omitted = built(
    {
      id: 'plain-show',
      name: 'Plain show',
      dates: ['2026-12-20'],
      price: '£4',
      place: 'Holt',
    },
    'events',
    '2026-12-17',
  );
  assert.equal(omitted.performer, undefined);
  assert.equal(omitted.offers.validFrom, undefined);
  assert.equal(omitted.offers.availability, IN_STOCK);

  const endedPlain = built(
    {
      id: 'plain-ended',
      name: 'Plain ended show',
      dates: ['2026-12-01'],
      price: '£4',
      place: 'Holt',
    },
    'events',
    '2026-12-17',
  );
  assert.equal(endedPlain.offers.availability, undefined);
  assert.equal(endedPlain.eventStatus, undefined);
  assert.equal(endedPlain.performer, undefined);
  assert.equal(endedPlain.offers.validFrom, undefined);

  const parsed = readOptionalEventFields({
    performer: [{ name: 'Ada Lark', type: 'Person', url: 'https://example.com/ada' }, 'Town band', { name: 'Holt Hall' }],
    validFrom: '2026-11-03',
    on_sale_date: '2026-11-01',
  });
  assert.deepEqual(parsed.warnings, []);
  assert.deepEqual(parsed.fields.performer, [
    { name: 'Ada Lark', type: 'Person', url: 'https://example.com/ada' },
    'Town band',
    'Holt Hall',
  ]);
  assert.equal(parsed.fields.validFrom, '2026-11-03');
  assert.equal(parsed.fields.on_sale_date, '2026-11-01');

  const invalid = readOptionalEventFields(
    {
      performer: [{ type: 'Robot' }, { name: 'Ada Lark', type: 'Robot', url: 'notaurl' }],
      validFrom: 'next week',
    },
    'sample',
  );
  assert.deepEqual(invalid.fields.performer, ['Ada Lark']);
  assert.equal(invalid.fields.validFrom, '');
  assert.equal(invalid.warnings.some((warning) => warning.includes('performer has an entry that is not a name')), true);
  assert.equal(invalid.warnings.some((warning) => warning.includes('performer type')), true);
  assert.equal(invalid.warnings.some((warning) => warning.includes('performer url')), true);
  assert.equal(invalid.warnings.some((warning) => warning.includes('validFrom')), true);

  const falselyInStock = {
    ...endedPlain,
    offers: { ...endedPlain.offers, availability: IN_STOCK },
  };
  assert.ok(eventJsonLdProblems(falselyInStock, 'plain-ended', 'events', '2026-12-17').some((problem) => problem.includes('InStock')));
  const missing = { ...omitted, offers: { ...omitted.offers } };
  delete missing.offers.availability;
  assert.ok(
    eventJsonLdProblems(missing, 'plain-show', 'events', '2026-12-17').some((problem) => problem.includes('availability')),
  );
});

test('the Christmas guide links to the events it can describe', () => {
  const source = readFileSync(path.join(root, 'src/pages/guides/christmas-with-kids-norfolk-2026.astro'), 'utf8');
  const linked = eventsLinkedInText(source, events).map((event) => event.id).sort();
  for (const id of [
    'banham-wonderland',
    'blickling-woolly',
    'bressingham-christmas',
    'christkindl-norwich-market',
    'highlodge-elf',
    'holkham-carols',
    'holkham-christmas-market',
    'klce-sleeping-beauty',
    'luminate-sandringham',
    'mon-father-christmas',
    'pensthorpe-pole',
    'sealife-santa',
  ]) {
    assert.ok(linked.includes(id), `${id} should be linked from the Christmas guide`);
  }
  const current = linked.filter((id) => eventIsCurrent(eventById(id), '2026-12-05'));
  assert.deepEqual(current.sort(), [
    'banham-wonderland',
    'blickling-woolly',
    'bressingham-christmas',
    'christkindl-norwich-market',
    'fairhaven-lights',
    'forum-christmas-carousel',
    'high-lodge-elf-trail',
    'highlodge-elf',
    'holkham-christmas-market',
    'holkham-festive-family-days',
    'klce-sleeping-beauty',
    'luminate-sandringham',
    'mon-father-christmas',
    'norwich-peter-pan',
    'pensthorpe-pole',
    'sealife-santa',
  ]);
});

test('JSON-LD founder-name check ignores St James place names', () => {
  const place = built(
    {
      id: 'norwich-puppet-theatre-hansel-and-gretel',
      name: 'Hansel and Gretel, Norwich Puppet Theatre',
      dates: ['2026-12-31'],
      place: 'Norwich Puppet Theatre, St James, Whitefriars, Norwich NR3 1TN',
      price: 'Adult £14, child £10',
      price_from: 10,
      blurb: 'This event has ended. Norwich Puppet Theatre, St James, Whitefriars, Norwich NR3 1TN.',
      url: 'https://puppettheatre.co.uk/family-shows/',
    },
    'events',
    '2027-01-01',
  );
  assert.deepEqual(eventJsonLdProblems(place, 'hansel', 'events', '2027-01-01'), []);

  const named = {
    ...place,
    description: 'A note from James Palmer',
  };
  assert.equal(
    eventJsonLdProblems(named, 'named', 'events', '2027-01-01').includes('named includes the founder name'),
    true,
  );
});
