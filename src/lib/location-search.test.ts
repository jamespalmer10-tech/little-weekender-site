import assert from 'node:assert/strict';
import test from 'node:test';
import { matchTown } from '../data/areas.ts';
import { HUB_CONTENT } from '../data/area-hubs.ts';
import { HOLT_ANCHOR, WROXHAM_ANCHOR, hubPageHref } from '../data/hub-pages.ts';
import { resolveEventCoords } from './coords.ts';
import { assertMappedHubs } from './hub-guard.ts';
import {
  eventsSearchEvent,
  formatMiles,
  locationNearMeData,
  locationSearchData,
  searchDaysOut,
  sortByDistance,
  trackingQuery,
  type DayOut,
} from './location-search.ts';

const holt = { lat: 52.9063, lng: 1.0883 };

function item(overrides: Partial<DayOut> & Pick<DayOut, 'id' | 'name' | 'town' | 'hub' | 'lat' | 'lng'>): DayOut {
  return {
    kind: 'event',
    href: `/events/${overrides.id}`,
    place: overrides.town,
    search: `${overrides.name} ${overrides.town}`.toLowerCase(),
    ...overrides,
  };
}

const catalogue: DayOut[] = [
  item({ id: 'castle', name: 'Castle day', town: 'Norwich', hub: 'norwich', lat: 52.63, lng: 1.297, place: 'Norwich Castle' }),
  item({ id: 'pen', name: 'Pensthorpe Santa', town: 'Fakenham', hub: 'north-norfolk', lat: 52.8226, lng: 0.8869, place: 'Pensthorpe' }),
  item({
    id: 'holkham-guide',
    kind: 'guide',
    name: 'Days out in Holkham with kids',
    town: 'Holkham',
    hub: 'north-norfolk',
    lat: 52.9503,
    lng: 0.8142,
    place: 'Holkham',
    href: '/guides/days-out-in-holkham-with-kids',
  }),
  item({ id: 'decoy', name: 'Sentinel', town: 'Great Yarmouth', hub: 'great-yarmouth-east-coast', lat: 41.123456, lng: 1.731 }),
];

test('holt matches Holt in North Norfolk and does not match Holkham', () => {
  const holtMatch = matchTown('holt');
  const holkham = matchTown('holkham');
  assert.equal(holtMatch?.town, 'Holt');
  assert.equal(holtMatch?.hub, 'north-norfolk');
  assert.equal(holkham?.town, 'Holkham');
  assert.equal(holkham?.hub, 'north-norfolk');
  assert.notEqual(holtMatch?.town, holkham?.town);
  assert.equal(matchTown('near holt')?.town, 'Holt');
  assert.equal(matchTown('holkham hall')?.town, 'Holkham');
  assert.equal(matchTown('  HoLt  ')?.town, 'Holt');
});

test('aliases and postcodes resolve to a canonical town and hub', () => {
  assert.equal(matchTown('wells')?.town, 'Wells-next-the-Sea');
  assert.equal(matchTown('gt yarmouth')?.town, 'Great Yarmouth');
  assert.equal(matchTown('yarmouth')?.hub, 'great-yarmouth-east-coast');
  assert.equal(matchTown("King's Lynn")?.town, "King's Lynn");
  assert.equal(matchTown('kings lynn')?.hub, 'west-norfolk');
  assert.equal(matchTown('NR25')?.town, 'Holt');
  assert.equal(matchTown('NR25 6AB')?.hub, 'north-norfolk');
  assert.equal(matchTown('pe30')?.town, "King's Lynn");
  assert.equal(matchTown('IP24 1AA')?.town, 'Thetford');
  assert.equal(matchTown('IP24 1AA')?.hub, 'breckland');
  assert.equal(matchTown('north walsham')?.hub, 'north-norfolk');
  assert.equal(matchTown('wroxham')?.hub, 'broads');
  assert.equal(matchTown('hoveton')?.hub, 'broads');
  assert.equal(matchTown('aylsham')?.town, 'Aylsham');
  assert.equal(matchTown('cromer')?.hub, 'north-norfolk');
  assert.equal(matchTown('sheringham')?.hub, 'north-norfolk');
  assert.equal(matchTown('diss')?.hub, 'south-norfolk');
  assert.equal(matchTown('bressingham')?.hub, 'south-norfolk');
  assert.equal(matchTown('bressingham')?.town, 'Bressingham');
  assert.equal(matchTown('Bressingham Steam')?.lat, 52.3833);
  assert.equal(matchTown('Bressingham Steam')?.lng, 1.05);
  assert.equal(matchTown('wymondham')?.hub, 'south-norfolk');
  assert.equal(matchTown('dereham')?.hub, 'breckland');
  assert.equal(matchTown('thetford')?.hub, 'breckland');
  assert.equal(matchTown('swaffham')?.hub, 'breckland');
  assert.equal(matchTown('welney')?.hub, 'west-norfolk');
  assert.equal(matchTown('welney')?.town, 'Welney');
  assert.equal(matchTown('wwt welney')?.hub, 'west-norfolk');
  assert.equal(matchTown('CB6 1UG')?.hub, 'west-norfolk');
  assert.equal(matchTown('hunstanton')?.hub, 'west-norfolk');
  assert.equal(matchTown('oxburgh')?.hub, 'west-norfolk');
  assert.equal(matchTown('oxburgh hall')?.town, 'Oxburgh');
  assert.equal(matchTown('oxborough')?.hub, 'west-norfolk');
  assert.equal(matchTown('gorleston')?.hub, 'great-yarmouth-east-coast');
  assert.equal(matchTown('fakenham')?.hub, 'north-norfolk');
  assert.equal(matchTown('attleborough')?.hub, 'breckland');
  assert.equal(matchTown('loddon')?.hub, 'south-norfolk');
  assert.equal(matchTown('harleston')?.hub, 'south-norfolk');
  assert.equal(matchTown('long stratton')?.hub, 'south-norfolk');

  for (let district = 1; district <= 35; district += 1) {
    assert.ok(matchTown(`NR${district}`), `NR${district}`);
  }
  for (let district = 30; district <= 38; district += 1) {
    assert.ok(matchTown(`PE${district}`), `PE${district}`);
  }
  for (let district = 20; district <= 27; district += 1) {
    assert.ok(matchTown(`IP${district}`), `IP${district}`);
  }
});

test('distance sorting is nearest first and miles stay approximate', () => {
  const sorted = sortByDistance(
    [
      { id: 'yarmouth', name: 'Yarmouth', lat: 52.608, lng: 1.73 },
      { id: 'holt', name: 'Holt', lat: 52.9063, lng: 1.0883 },
      { id: 'fakenham', name: 'Fakenham', lat: 52.83, lng: 0.851 },
    ],
    holt,
  );
  assert.deepEqual(
    sorted.map((item) => item.id),
    ['holt', 'fakenham', 'yarmouth'],
  );
  assert.ok(sorted[0].miles < sorted[1].miles);
  assert.equal(formatMiles(0.2), 'under a mile');
  assert.equal(formatMiles(1.2), 'about 1 mile');
  assert.equal(formatMiles(4.4), 'about 4 miles');
});

test('a known town with no local events still returns nearby days out in that hub', () => {
  const result = searchDaysOut({ rawQuery: 'holt', source: 'homepage', items: catalogue });
  assert.equal(result.event.matched_hub, 'north-norfolk');
  assert.equal(result.event.matched_town, 'Holt');
  assert.equal(result.event.zero_results, false);
  assert.equal(result.event.near_me, false);
  assert.equal(result.nearby, true);
  assert.ok(result.items.length > 0);
  assert.equal(result.message, "Nothing in Holt this week — here's what's on nearby in North Norfolk");
  assert.equal(result.hubHref, '/areas/north-norfolk/#holt');
  assert.equal(result.hubName, 'North Norfolk');
  const cromer = searchDaysOut({ rawQuery: 'cromer', source: 'homepage', items: catalogue });
  assert.equal(cromer.nearby, true);
  assert.equal(cromer.hubHref, '/areas/north-norfolk/');
  const wymondham = searchDaysOut({ rawQuery: 'wymondham', source: 'homepage', items: catalogue });
  assert.equal(wymondham.nearby, true);
  assert.equal(wymondham.hubHref, '/areas/south-norfolk/#wymondham');
  assert.equal(hubPageHref('north-norfolk', 'Holt'), `/areas/north-norfolk/#${HOLT_ANCHOR}`);
  assert.equal(hubPageHref('norwich'), '/areas/norwich/');
  assert.equal(hubPageHref('norwich', 'Norwich'), '/areas/norwich/#norwich');
  assert.equal(hubPageHref('broads', 'Wroxham'), `/areas/broads/#${WROXHAM_ANCHOR}`);
  assert.equal(hubPageHref('broads', 'Hoveton'), `/areas/broads/#${WROXHAM_ANCHOR}`);
  assert.ok(HUB_CONTENT['north-norfolk']?.features.some((feature) => feature.id === HOLT_ANCHOR));
  assert.ok(HUB_CONTENT.norwich?.towns.some((town) => town.name === 'Norwich'));
  assert.ok(HUB_CONTENT.broads?.features.some((feature) => feature.id === WROXHAM_ANCHOR));
  assert.ok(result.items.every((item) => item.hub === 'north-norfolk'));
  assert.ok(result.items[0].miles <= (result.items[1]?.miles ?? result.items[0].miles));
  const tracked = locationSearchData(result.event);
  const dumped = JSON.stringify(tracked);
  assert.equal(dumped.includes('41.123456'), false);
  assert.equal(dumped.includes('52.9063'), false);
  assert.equal(dumped.includes('1.0883'), false);
  assert.equal(dumped.includes('"lat"'), false);
  assert.equal(dumped.includes('"lng"'), false);
  assert.deepEqual(Object.keys(tracked ?? {}).sort(), [
    'matched_hub',
    'matched_town',
    'near_me',
    'query',
    'result_count',
    'source',
    'zero_results',
  ]);
});

test('an unknown term is an empty search with matched_hub none', () => {
  const result = searchDaysOut({ rawQuery: '  Atlantis   Bay  ', source: 'homepage', items: catalogue });
  assert.equal(result.event.matched_hub, 'none');
  assert.equal(result.event.matched_town, 'none');
  assert.equal(result.event.zero_results, true);
  assert.equal(result.event.result_count, 0);
  assert.equal(result.event.query, 'atlantis bay');
  assert.equal(result.items.length, 0);
  assert.equal(trackingQuery(`  ${'Norwich '.repeat(20)}`), trackingQuery('norwich '.repeat(20)).slice(0, 60));
  assert.equal(trackingQuery('  Too   Many Spaces  ').length <= 60, true);
  assert.equal(trackingQuery('  HoLt   '), 'holt');
});

test('near-me payloads keep the hub and drop the coordinates', () => {
  const granted = locationNearMeData({ status: 'granted', origin: holt, resultCount: 4 });
  assert.equal(granted?.status, 'granted');
  assert.equal(granted?.matched_hub, 'north-norfolk');
  assert.equal(granted?.result_count, 4);
  assert.equal(JSON.stringify(granted).includes('52.9063'), false);
  assert.equal(JSON.stringify(granted).includes('lat'), false);

  const denied = locationNearMeData({ status: 'denied' });
  assert.deepEqual(denied, { status: 'denied', matched_hub: 'none' });
  assert.equal(JSON.stringify(denied).includes('52.9063'), false);
  assert.equal(JSON.stringify(denied).includes('lng'), false);

  const unavailable = locationNearMeData({ status: 'unavailable' });
  assert.equal(unavailable?.status, 'unavailable');
  const timeout = locationNearMeData({ status: 'timeout' });
  assert.equal(timeout?.status, 'timeout');
  assert.equal(timeout?.matched_hub, 'none');
});

test('events search tracking uses the same place contract', () => {
  const hit = eventsSearchEvent('Holt', 3);
  assert.equal(hit?.query, 'holt');
  assert.equal(hit?.source, 'events');
  assert.equal(hit?.matched_hub, 'north-norfolk');
  assert.equal(hit?.matched_town, 'Holt');
  assert.equal(hit?.result_count, 3);
  assert.equal(hit?.zero_results, false);
  const miss = eventsSearchEvent('atlantis', 0);
  assert.equal(miss?.matched_hub, 'none');
  assert.equal(miss?.zero_results, true);
  assert.equal(JSON.stringify(hit).includes('lat'), false);
});

test('an unmapped town fails the hub guard', () => {
  assert.throws(
    () => assertMappedHubs([{ name: 'Atlantis day', place: 'Atlantis', hub: '' }], 'Test'),
    /not mapped to a hub/,
  );
});

test('venue lookup pins known venues and flags unknown ones', () => {
  const blickling = resolveEventCoords({}, ['A Woolly Winter Adventure, Blickling Hall', 'Blickling, nr Aylsham']);
  assert.equal(blickling.lat, 52.8117);
  assert.equal(blickling.lng, 1.2318);
  assert.equal(blickling.warning, '');

  const explicit = resolveEventCoords({ lat: 52.5, lng: 1.2 }, ['Atlantis']);
  assert.equal(explicit.lat, 52.5);
  assert.equal(explicit.lng, 1.2);
  assert.equal(explicit.warning, '');

  const unknown = resolveEventCoords({}, ['Atlantis']);
  assert.equal(unknown.lat, null);
  assert.equal(unknown.lng, null);
  assert.match(unknown.warning, /venue is not in the lookup/);
});
