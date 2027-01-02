import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { eventDateLabel, eventMetaDescription, type EventDescriptionSource } from './event-description.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const weeksDir = path.join(root, 'src/data/weeks');

interface ListedEvent extends EventDescriptionSource {
  id: string;
  name: string;
}

function loadEvents(): ListedEvent[] {
  const events: ListedEvent[] = [];
  for (const file of readdirSync(weeksDir).filter((name) => name.endsWith('.json'))) {
    const week = JSON.parse(readFileSync(path.join(weeksDir, file), 'utf8')) as {
      events?: unknown[];
      also_this_week?: unknown[];
    };
    for (const list of [week.events ?? [], week.also_this_week ?? []]) {
      for (const item of list) {
        if (!item || typeof item !== 'object') continue;
        const row = item as Record<string, unknown>;
        const name = text(row.name);
        if (!name) continue;
        events.push({
          id: text(row.id) || name,
          name,
          dates: Array.isArray(row.dates) ? row.dates.filter((date): date is string => typeof date === 'string') : [],
          when_label: text(row.when_label),
          place: text(row.place),
          area: text(row.area),
          price: text(row.price),
          blurb: text(row.blurb),
        });
      }
    }
  }
  for (const file of ['src/data/daily-events.json', 'src/data/retained-events.json']) {
    const rows = JSON.parse(readFileSync(path.join(root, file), 'utf8')) as unknown[];
    for (const item of rows) {
      if (!item || typeof item !== 'object') continue;
      const row = item as Record<string, unknown>;
      const name = text(row.name);
      if (!name) continue;
      events.push({
        id: text(row.id) || name,
        name,
        dates: Array.isArray(row.dates) ? row.dates.filter((date): date is string => typeof date === 'string') : [],
        when_label: text(row.when_label),
        place: text(row.place),
        area: text(row.area),
        price: text(row.price),
        blurb: text(row.blurb),
      });
    }
  }
  return events;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

const events = loadEvents();

test('every listed event description is 155 characters or fewer and keeps date, place and price', () => {
  assert.ok(events.length > 0);
  for (const event of events) {
    for (const ended of [false, true]) {
      const description = eventMetaDescription(event, { ended });
      assert.ok(description.length <= 155, `${event.id} ${description.length}: ${description}`);
      if (ended) assert.match(description, /^This event has ended\./);
      const date = eventDateLabel(event);
      const place = (event.place || event.area || '').replace(/\s+/g, ' ').trim();
      const price = (event.price || '').replace(/\s+/g, ' ').trim();
      const facts = [date, place, price].filter(Boolean).join('. ');
      const prefix = ended ? 'This event has ended. ' : '';
      if (`${prefix}${facts}.`.length <= 155) {
        if (date) assert.ok(description.includes(date), `${event.id} date: ${description}`);
        if (place) assert.ok(description.includes(place), `${event.id} place: ${description}`);
        if (price) assert.ok(description.includes(price), `${event.id} price: ${description}`);
      }
    }
  }
});

test('the Hickling raptor roost description stays a complete sentence', () => {
  const daily = JSON.parse(readFileSync(path.join(root, 'src/data/daily-events.json'), 'utf8')) as (EventDescriptionSource & {
    id?: string;
  })[];
  const event = daily.find((item) => item.id === 'hickling-wildlife-watch-raptor-roost');
  assert.ok(event);
  const description = eventMetaDescription(event);
  assert.equal(
    description,
    "Sat 9 Jan. Norfolk Wildlife Trust Hickling Broad and Marshes, Stubb Road, Hickling NR12 0BW. Children's tickets from £5.73 online.",
  );
  assert.ok(description.length <= 160, description);
  assert.match(description, /\.$/);
  assert.equal(/one adult per paying\.?$/i.test(description), false);
});

test('every event description is a complete sentence of 160 characters or fewer', () => {
  const dangling = /\b(?:and|or|the|a|an|of|for|to|with|from|in|on|at|by|plus|incl|including|under|over|new)\.?$/i;
  for (const event of events) {
    for (const ended of [false, true]) {
      const description = eventMetaDescription(event, { ended });
      assert.ok(description.length <= 160, `${event.id} ${description.length}: ${description}`);
      assert.match(description, /[.!?]$/, `${event.id}: ${description}`);
      assert.equal(dangling.test(description), false, `${event.id}: ${description}`);
      assert.equal(/\/\.$/.test(description), false, `${event.id}: ${description}`);
    }
  }
});

test('named older listings keep complete meta descriptions', () => {
  const expected: Record<string, RegExp> = {
    'hippodrome-christmas-spectacular': /Hippodrome Circus/,
    'maddermarket-box-of-delights': /Maddermarket Theatre/,
    'oxburgh-back-home-for-christmas': /Oxburgh Hall/,
    'sainsbury-centre-mini-studio': /Sainsbury Centre/,
    'sheringham-little-theatre-sleeping-beauty': /Sheringham Little Theatre/,
    'time-and-tide-wheelie-sparkly-winter': /Time and Tide Museum/,
  };
  for (const [id, place] of Object.entries(expected)) {
    const event = events.find((item) => item.id === id);
    assert.ok(event, id);
    const description = eventMetaDescription(event);
    assert.match(description, place);
    assert.match(description, /\.$/);
    assert.ok(description.length <= 160, description);
    assert.equal(/New\.$/.test(description), false, description);
    assert.equal(/NHS \/\.$/.test(description), false, description);
    assert.equal(/adult\.$/.test(description), false, description);
    assert.equal(/babies\.$/.test(description), false, description);
  }
});

test('the Eaton Park description names the date, the park and the price', () => {
  const event = events.find((item) => item.id === 'eaton-park-tunnel-of-lights');
  assert.ok(event);
  const description = eventMetaDescription(event);
  assert.match(description, /Sun 13 Dec/);
  assert.match(description, /Norwich \(Eaton Park\)/);
  assert.match(description, /£1/);
  assert.ok(description.length <= 155, description);
});
