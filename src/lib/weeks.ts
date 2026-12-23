/**
 * Weekly issues live in src/data/weeks as the newsletter JSON export.
 * Pages only talk to this file. A later Supabase table can replace the
 * file read inside getWeeks() and leave the components alone.
 *
 * excluded, blockers, and each event's evidence are dropped here and
 * must not be rendered.
 *
 * Old week files stay in the repo. getPublishedEvents() is every event
 * those files have ever listed, so /events/<id>/ is not deleted when the
 * week ends. Listings use getUpcomingEvents() and getHomepageEvents().
 * Daily additions live in src/data/daily-events.json, separate from the
 * weekly newsletter issues. They appear on upcoming listings and keep
 * their own event pages, and they stay off archive issue pages.
 * Ids in src/data/removed-events.json are left out of weeks, listings,
 * and pages, including when a later week file names them again.
 */

import dailyRaw from '../data/daily-events.json';
import removedRaw from '../data/removed-events.json';
import retainedRaw from '../data/retained-events.json';
import { resolveEventCoords } from './coords.ts';
import { mainPriceAmount, readOptionalEventFields, schemaAvailability, type EventPerformerInput } from './event-jsonld.ts';
import { assertMappedHubs } from './hub-guard.ts';
import { isCurrentListing, mergeIsoDates, omitRemovedEvents, parseLooseDates, removedEventIds, slugify } from './published-events.ts';
import { featuredFirst } from './listing-order.ts';
import { addDays, formatWeekRange, placeEventDates, selectHomepageWeek } from './week-range.ts';

export { addDays, formatWeekRange };

export interface EventImage {
  src: string;
  width: number;
  height: number;
  alt: string;
  credit: string;
  author: string;
  licence: string;
  licence_url: string;
  source_page: string;
}

export type PriceTier = 'free' | 'under5' | 'paid';

export interface NewsletterEvent {
  id: string;
  area: string;
  area_label: string;
  area_slug: string;
  emoji: string;
  colour: string;
  accent: string;
  name: string;
  when_label: string;
  dates: string[];
  times: string;
  place: string;
  lat: number | null;
  lng: number | null;
  town: string;
  hub: string;
  price: string;
  price_band: string;
  price_tier: PriceTier;
  /** Lowest ticket price, when the newsletter stored one. Null when it did not. */
  price_from: number | null;
  /** Ticket on-sale date, when the newsletter stored one. */
  on_sale_date: string;
  /** Publish date, when the newsletter stored one. Not the date we checked the listing. */
  publish_date: string;
  /** Offer validFrom, when the newsletter stored one. Not copied from other dates. */
  validFrom: string;
  /** Named performers. A string, or `{ name, type?, url? }`. Empty when the listing does not name one. */
  performer: EventPerformerInput[];
  /** Organiser name, when the newsletter stored one. */
  organiser: string;
  ages: string;
  age_min: number | null;
  age_max: number | null;
  age_label: string;
  booking: string;
  availability: string;
  /** Structured sales status such as SoldOut or on_sale. Empty when the file has none. */
  availability_status: string;
  blurb: string;
  caveat: string;
  url: string;
  tags: string[];
  indoor: boolean | null;
  image: EventImage | null;
  /** Set when this event is the issue’s lead. Absent on every other event. */
  featured?: boolean;
}

export interface WeekMeta {
  week_start: string;
  week_end: string;
  /** Set when events.json names the issue. Empty uses the computed range. */
  label: string;
  subject: string;
  intro: string;
  preview: string;
}

export interface NewsletterWeek {
  slug: string;
  meta: WeekMeta;
  events: NewsletterEvent[];
  also_this_week: NewsletterEvent[];
}

export interface DayGroup {
  date: string;
  label: string;
  events: NewsletterEvent[];
}

const PALETTE = [
  { colour: '#FFD45A', accent: '#30233E' },
  { colour: '#CDE8F6', accent: '#30233E' },
  { colour: '#DDE9C5', accent: '#30233E' },
  { colour: '#FFF8E8', accent: '#30233E' },
];

/** Card fills from the brand palette. Rainy-day and indoor use seaside blue, outdoor uses leaf green, and everything else uses sunshine. */
export function brandSurface(tags: string[]): { card: string; accent: string } {
  const rainy = tags.includes('rainy-day') || tags.includes('indoor');
  const outdoor = tags.includes('outdoor');
  if (rainy) return { card: '#CDE8F6', accent: '#30233E' };
  if (outdoor) return { card: '#DDE9C5', accent: '#30233E' };
  return { card: '#FFD45A', accent: '#30233E' };
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const HEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

const weekFiles = import.meta.glob('../data/weeks/*.json', {
  eager: true,
  import: 'default',
}) as Record<string, unknown>;

function structuredAvailability(value: unknown): string {
  const text = asString(value);
  return text && schemaAvailability(text) ? text : '';
}

function asString(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

function safeHex(value: unknown, fallback: string): string {
  const raw = asString(value);
  return HEX.test(raw) ? raw : fallback;
}

function safeUrl(value: unknown): string {
  const raw = asString(value);
  if (!raw) return '';
  try {
    const url = new URL(raw);
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.href;
  } catch {
    return '';
  }
  return '';
}

function asDates(value: unknown): string[] {
  const source = Array.isArray(value) ? value : [value];
  const dates = source.map(asString).filter((date) => ISO_DATE.test(date));
  return [...new Set(dates)].sort();
}

function asTimes(value: unknown): string {
  if (Array.isArray(value)) return value.map(asString).filter(Boolean).join(', ');
  return asString(value);
}

function asNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function hasOwn(row: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(row, key);
}

function areaLabel(area: string, place: string): string {
  const source = (area || place).trim();
  if (!source) return '';
  const head = source.split(',')[0]?.trim() ?? source;
  const trimmed = head
    .replace(/\b(seafront|city centre|north coast|west coast|the broads)\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return trimmed || head;
}

function inferAge(ages: string): { age_min: number | null; age_max: number | null; age_label: string } {
  const text = ages.trim();
  if (!text) return { age_min: null, age_max: null, age_label: '' };
  if (/all ages/i.test(text)) return { age_min: 0, age_max: null, age_label: 'All ages' };
  const range = text.match(/(\d+)\s*[–-]\s*(\d+)/);
  if (range) {
    const age_min = Number(range[1]);
    const age_max = Number(range[2]);
    return { age_min, age_max, age_label: `Ages ${age_min}–${age_max}` };
  }
  const plus = text.match(/(\d+)\s*\+/);
  if (plus) {
    const age_min = Number(plus[1]);
    return { age_min, age_max: null, age_label: `Ages ${age_min}+` };
  }
  if (/\bbab(?:y|ies)\b/i.test(text)) return { age_min: 0, age_max: 1, age_label: 'Babies' };
  if (/\btoddlers?\b/i.test(text)) return { age_min: 1, age_max: 3, age_label: 'Toddlers' };
  if (/pre-?school/i.test(text)) return { age_min: 3, age_max: 5, age_label: 'Preschool' };
  return { age_min: null, age_max: null, age_label: '' };
}

function inferPriceTier(price: string, priceBand: string): PriceTier {
  const band = priceBand.toLowerCase();
  if (band === 'free' || /^free\b/i.test(price.trim())) return 'free';
  const amount = mainPriceAmount(price);
  if (amount != null && amount < 5) return 'under5';
  return 'paid';
}

function textHas(text: string, words: string[]): boolean {
  return words.some((word) => new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text));
}

/** Guess tags when the export has no explicit tags or indoor flag. */
export function inferDiscoveryTags(parts: string[]): { tags: string[]; indoor: boolean | null } {
  const text = parts.join('\n').toLowerCase();
  const indoorHit = textHas(text, ['indoor', 'museum', 'aquarium', 'gallery']);
  const parade = /\bparade\b/.test(text) && !text.includes('marine parade');
  const outdoorHit =
    textHas(text, ['outdoor', 'outdoors', 'woodland', 'woods', 'bandstand', 'in the woods']) ||
    parade ||
    (text.includes('seafront') && !indoorHit);
  const rainyHit = textHas(text, ['rainy-day', 'rainy day', 'rainy']);
  const festiveHit = textHas(text, [
    'christmas',
    'festive',
    'lantern',
    'santa',
    'elf',
    'grotto',
    'panto',
    'switch-on',
    'switch on',
  ]);
  const tags: string[] = [];
  if (indoorHit) tags.push('indoor');
  if (outdoorHit) tags.push('outdoor');
  if (rainyHit) tags.push('rainy-day');
  if (festiveHit) tags.push('festive');
  let indoor: boolean | null = null;
  if (indoorHit && !outdoorHit) indoor = true;
  else if (outdoorHit && !indoorHit) indoor = false;
  return { tags, indoor };
}

const LOCAL_IMAGE = /^\/event-images\/[a-z0-9]+(?:-[a-z0-9]+)*\.webp$/;

function normalizeImage(raw: unknown): EventImage | null {
  const row = asRecord(raw);
  const src = asString(row.src);
  const alt = asString(row.alt);
  const width = asNumber(row.width);
  const height = asNumber(row.height);
  if (!LOCAL_IMAGE.test(src) || !alt || !width || !height) return null;
  return {
    src,
    width,
    height,
    alt,
    credit: asString(row.credit),
    author: asString(row.author),
    licence: asString(row.licence),
    licence_url: safeUrl(row.licence_url),
    source_page: safeUrl(row.source_page),
  };
}

function attachLocation(
  event: { name: string; place: string; area: string },
  row: Record<string, unknown>,
): { lat: number | null; lng: number | null; town: string; hub: string } {
  const resolved = resolveEventCoords({ lat: row.lat, lng: row.lng }, [event.name, event.place, event.area]);
  return {
    lat: resolved.lat,
    lng: resolved.lng,
    town: resolved.place?.town ?? '',
    hub: resolved.place?.hub ?? '',
  };
}

function applyDiscovery(
  event: Omit<
    NewsletterEvent,
    | 'area_label'
    | 'area_slug'
    | 'price_tier'
    | 'age_min'
    | 'age_max'
    | 'age_label'
    | 'tags'
    | 'indoor'
    | 'image'
    | 'lat'
    | 'lng'
    | 'town'
    | 'hub'
  >,
  row: Record<string, unknown>,
): NewsletterEvent {
  const area_label = asString(row.area_label) || areaLabel(event.area, event.place);
  const area_slug = asString(row.area_slug) || (area_label ? slugify(area_label) : '');
  const inferredAge = inferAge(event.ages);
  const age_min = hasOwn(row, 'age_min') ? asNumber(row.age_min) : inferredAge.age_min;
  const age_max = hasOwn(row, 'age_max') ? asNumber(row.age_max) : inferredAge.age_max;
  const age_label = inferredAge.age_label;
  const inferred = inferDiscoveryTags([event.name, event.blurb, event.caveat, event.place, event.ages, event.times]);
  const explicitTags = Array.isArray(row.tags)
    ? row.tags.map(asString).map((tag) => tag.toLowerCase()).filter(Boolean)
    : null;
  const indoor = typeof row.indoor === 'boolean' ? row.indoor : inferred.indoor;
  let tags = explicitTags ?? inferred.tags;
  if (indoor === true && !tags.includes('indoor')) tags = [...tags, 'indoor'];
  if (indoor === false) tags = tags.filter((tag) => tag !== 'indoor');
  return {
    ...event,
    area_label,
    area_slug,
    price_tier: inferPriceTier(event.price, event.price_band),
    age_min,
    age_max,
    age_label,
    tags,
    indoor,
    image: normalizeImage(row.image),
    ...attachLocation(event, row),
  };
}

function assertCoordinates(events: NewsletterEvent[], where: string): void {
  const missing = events.filter((event) => event.lat == null || event.lng == null);
  if (missing.length === 0) return;
  const list = missing.map((event) => event.id || event.name).join(', ');
  throw new Error(`${where} missing coordinates: ${list}. Add lat and lng, or a venue in src/data/venues.ts.`);
}

function normalizeEvent(raw: unknown, index: number): NewsletterEvent | null {
  if (typeof raw === 'string') {
    const name = raw.trim();
    if (!name) return null;
    const palette = PALETTE[index % PALETTE.length];
    return applyDiscovery(
      {
        id: slugify(name),
        area: '',
        emoji: '',
        colour: palette.colour,
        accent: palette.accent,
        name,
        when_label: '',
        dates: [],
        times: '',
        place: '',
        price: '',
        price_band: '',
        price_from: null,
        on_sale_date: '',
        publish_date: '',
        validFrom: '',
        performer: [],
        organiser: '',
        ages: '',
        booking: '',
        availability: '',
        availability_status: '',
        blurb: '',
        caveat: '',
        url: '',
        featured: false,
      },
      {},
    );
  }

  const row = asRecord(raw);
  const name = asString(row.name) || asString(row.title);
  if (!name) return null;
  const palette = PALETTE[index % PALETTE.length];
  const optional = readOptionalEventFields(row);

  return applyDiscovery(
    {
      id: asString(row.id) || slugify(name),
      area: asString(row.area),
      emoji: asString(row.emoji),
      colour: safeHex(row.colour ?? row.color, palette.colour),
      accent: safeHex(row.accent, palette.accent),
      name,
      when_label: asString(row.when_label) || asString(row.when),
      dates: asDates(row.dates),
      times: asTimes(row.times),
      place: asString(row.place) || asString(row.venue),
      price: asString(row.price),
      price_band: asString(row.price_band).toLowerCase(),
      price_from: optional.fields.price_from,
      on_sale_date: optional.fields.on_sale_date,
      publish_date: optional.fields.publish_date,
      validFrom: optional.fields.validFrom,
      performer: optional.fields.performer,
      organiser: optional.fields.organiser,
      ages: asString(row.ages) || asString(row.age_range) || asString(row.age),
      booking: asString(row.booking),
      availability: asString(row.availability),
      availability_status: structuredAvailability(row.availability_status),
      blurb: asString(row.blurb) || asString(row.description) || asString(row.summary),
      caveat: asString(row.caveat),
      url: safeUrl(row.url) || safeUrl(row.link),
      featured: row.featured === true,
    },
    row,
  );
}

export function londonISODate(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function formatDay(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(date);
}

function slugFromPath(path: string): string {
  const name = path.split('/').pop() ?? '';
  return name.replace(/\.json$/i, '');
}

function readMeta(raw: unknown, slug: string): WeekMeta | null {
  const meta = asRecord(raw);
  const nested = asRecord(meta.week);
  const weekStart =
    asString(meta.week_start) ||
    asString(meta.start) ||
    asString(meta.monday) ||
    asString(meta.from) ||
    asString(nested.start) ||
    asString(nested.week_start) ||
    (ISO_DATE.test(slug) ? slug : '');

  if (!ISO_DATE.test(weekStart)) return null;

  let weekEnd =
    asString(meta.week_end) ||
    asString(meta.end) ||
    asString(meta.sunday) ||
    asString(meta.to) ||
    asString(nested.end) ||
    asString(nested.week_end) ||
    addDays(weekStart, 6);

  if (!ISO_DATE.test(weekEnd) || weekEnd < weekStart) weekEnd = addDays(weekStart, 6);

  return {
    week_start: weekStart,
    week_end: weekEnd,
    label: asString(meta.label) || asString(meta.range_label) || asString(meta.week_label),
    subject: asString(meta.subject) || asString(meta.title) || asString(meta.headline) || 'This week in Norfolk',
    intro:
      asString(meta.intro) ||
      asString(meta.introduction) ||
      asString(meta.standfirst) ||
      asString(meta.preheader),
    preview: asString(meta.preview) || asString(meta.preview_text) || asString(meta.preheader),
  };
}

function normalizeWeek(raw: unknown, slug: string): NewsletterWeek | null {
  const file = asRecord(raw);
  const meta = readMeta(file.meta, slug);
  if (!meta) return null;

  const year = Number(meta.week_start.slice(0, 4));
  const month = Number(meta.week_start.slice(5, 7));
  const fillDates = (event: NewsletterEvent): NewsletterEvent => {
    if (event.dates.length > 0) return event;
    const dates = parseLooseDates(`${event.when_label} ${event.name}`, year, month);
    return dates.length > 0 ? { ...event, dates } : event;
  };

  const removed = removedIds();
  const events = omitRemovedEvents(
    (Array.isArray(file.events) ? file.events : [])
      .map((item, index) => normalizeEvent(item, index))
      .filter((item): item is NewsletterEvent => item !== null)
      .map(fillDates),
    removed,
  );

  const also = omitRemovedEvents(
    (Array.isArray(file.also_this_week) ? file.also_this_week : [])
      .map((item, index) => normalizeEvent(item, index))
      .filter((item): item is NewsletterEvent => item !== null)
      .map(fillDates),
    removed,
  );

  return {
    slug: ISO_DATE.test(slug) ? slug : meta.week_start,
    meta,
    events,
    also_this_week: also,
  };
}

/** Every saved week, oldest first. */
export function getWeeks(): NewsletterWeek[] {
  return Object.entries(weekFiles)
    .map(([path, raw]) => normalizeWeek(raw, slugFromPath(path)))
    .filter((week): week is NewsletterWeek => week !== null)
    .sort((a, b) => a.meta.week_start.localeCompare(b.meta.week_start) || a.slug.localeCompare(b.slug));
}

/**
 * The homepage issue for today in Europe/London.
 * A published issue that starts today or tomorrow is shown at build time,
 * so a Thursday deploy shows the issue that starts on Friday.
 * Further ahead, the window that contains today wins. A gap before the next
 * file shows that next issue. If every issue is in the past, the latest stays up.
 */
export function getCurrentWeek(now = new Date()): NewsletterWeek | null {
  return selectHomepageWeek(getWeeks(), londonISODate(now));
}

/** Events for the current week. Same list the homepage renders. */
export function getEvents(now = new Date()): NewsletterEvent[] {
  return getHomepageEvents(now);
}

/** Current week's events that have not already finished. A featured event leads, then Friday first when the issue starts on Friday. */
export function getHomepageEvents(now = new Date()): NewsletterEvent[] {
  const week = getCurrentWeek(now);
  if (!week) return [];
  const today = londonISODate(now);
  const sortKey = (event: NewsletterEvent) =>
    event.dates.find((date) => date >= today) ?? event.dates[0] ?? week.meta.week_start;
  const events = week.events
    .filter((event) => isCurrentListing(event.dates, today))
    .map((event, index) => ({ event, index }))
    .sort((a, b) => featuredFirst(a.event, b.event) || sortKey(a.event).localeCompare(sortKey(b.event)) || a.index - b.index)
    .map((item) => item.event);
  assertCoordinates(events, 'Current events');
  assertMappedHubs(events, 'Current events');
  return events;
}

function absorbUpcoming(
  byId: Map<string, NewsletterEvent>,
  event: NewsletterEvent,
  today: string,
  weekEnd?: string,
): void {
  if (!isCurrentListing(event.dates, today, weekEnd)) return;
  const dates = event.dates.filter((date) => date >= today).sort();
  const next = { ...event, dates: dates.length > 0 ? dates : event.dates };
  const existing = byId.get(event.id);
  if (!existing) {
    byId.set(event.id, next);
    return;
  }
  const merged = [...new Set([...existing.dates, ...next.dates])].filter((date) => date >= today).sort();
  byId.set(event.id, { ...next, dates: merged.length > 0 ? merged : next.dates });
}

/**
 * Every event still to come, from every week file and from daily additions.
 * Same id keeps one record and the union of upcoming dates. Past dates are
 * dropped here, at build time. Retained events are not listed: they were
 * taken out of the issue on purpose.
 */
export function getUpcomingEvents(now = new Date()): NewsletterEvent[] {
  const today = londonISODate(now);
  const byId = new Map<string, NewsletterEvent>();

  for (const week of getWeeks()) {
    for (const event of [...week.events, ...week.also_this_week]) {
      absorbUpcoming(byId, event, today, week.meta.week_end);
    }
  }

  for (const event of loadDailyEvents()) {
    const existing = byId.get(event.id);
    if (existing) {
      absorbUpcoming(byId, { ...event, ...existing, dates: event.dates }, today);
      continue;
    }
    absorbUpcoming(byId, event, today);
  }

  const upcoming = [...byId.values()].sort(
    (a, b) =>
      featuredFirst(a, b) || (a.dates[0] ?? '9999').localeCompare(b.dates[0] ?? '9999') || a.name.localeCompare(b.name),
  );
  assertCoordinates(upcoming, 'Current events');
  assertMappedHubs(upcoming, 'Current events');
  return upcoming;
}

/** Daily additions that have not ended. Kept off the weekly homepage issue. */
export function getHomepageDailyEvents(now = new Date()): NewsletterEvent[] {
  const today = londonISODate(now);
  const weekIds = new Set(getHomepageEvents(now).map((event) => event.id));
  const events = loadDailyEvents()
    .filter((event) => isCurrentListing(event.dates, today) && !weekIds.has(event.id))
    .map((event) => {
      const dates = event.dates.filter((date) => date >= today).sort();
      return { ...event, dates: dates.length > 0 ? dates : event.dates };
    })
    .sort((a, b) => (a.dates[0] ?? '9999').localeCompare(b.dates[0] ?? '9999') || a.name.localeCompare(b.name));
  assertCoordinates(events, 'Daily additions');
  assertMappedHubs(events, 'Daily additions');
  return events;
}

export function getUpcomingEvent(id: string, now = new Date()): NewsletterEvent | undefined {
  return getUpcomingEvents(now).find((event) => event.id === id);
}

function removedIds(): Set<string> {
  return removedEventIds(Array.isArray(removedRaw) ? removedRaw : []);
}

function loadRetainedEvents(): NewsletterEvent[] {
  const rows = Array.isArray(retainedRaw) ? retainedRaw : [];
  return omitRemovedEvents(
    rows
      .map((item, index) => normalizeEvent(item, index))
      .filter((item): item is NewsletterEvent => item !== null),
    removedIds(),
  );
}

function loadDailyEvents(): NewsletterEvent[] {
  const rows = Array.isArray(dailyRaw) ? dailyRaw : [];
  return omitRemovedEvents(
    rows
      .map((item, index) => normalizeEvent(item, index))
      .filter((item): item is NewsletterEvent => item !== null),
    removedIds(),
  );
}

/**
 * Every published event, oldest week first, one record per id.
 * Dates are the union of every week that listed it. A newer week wins
 * the other fields. daily-events.json adds listings that were never in
 * an issue. retained-events.json can keep an event whose week file was
 * deleted. removed-events.json is applied first, so a removed id is not
 * published from either source.
 */
export function getPublishedEvents(): NewsletterEvent[] {
  const byId = new Map<string, NewsletterEvent>();

  const absorbWeek = (event: NewsletterEvent) => {
    const existing = byId.get(event.id);
    if (!existing) {
      byId.set(event.id, event);
      return;
    }
    byId.set(event.id, {
      ...event,
      dates: mergeIsoDates(existing.dates, event.dates),
      image: event.image ?? existing.image,
      url: event.url || existing.url,
      blurb: event.blurb || existing.blurb,
      caveat: event.caveat || existing.caveat,
    });
  };

  for (const week of getWeeks()) {
    for (const event of [...week.events, ...week.also_this_week]) absorbWeek(event);
  }

  for (const event of loadDailyEvents()) {
    const existing = byId.get(event.id);
    if (!existing) {
      byId.set(event.id, event);
      continue;
    }
    byId.set(event.id, {
      ...existing,
      dates: mergeIsoDates(existing.dates, event.dates),
      image: existing.image ?? event.image,
      url: existing.url || event.url,
      blurb: existing.blurb || event.blurb,
      caveat: existing.caveat || event.caveat,
    });
  }

  for (const event of loadRetainedEvents()) {
    const existing = byId.get(event.id);
    if (!existing) {
      byId.set(event.id, event);
      continue;
    }
    byId.set(event.id, {
      ...existing,
      dates: mergeIsoDates(existing.dates, event.dates),
      image: existing.image ?? event.image,
      url: existing.url || event.url,
      blurb: existing.blurb || event.blurb,
      caveat: existing.caveat || event.caveat,
    });
  }

  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, 'en-GB') || a.id.localeCompare(b.id));
}

export function priceBadge(event: NewsletterEvent): string {
  if (event.price_tier === 'free') return 'Free';
  if (event.price_tier === 'under5') return 'Under £5';
  return 'Paid';
}

export function formatShortDate(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(date);
}

export function formatEventDates(event: NewsletterEvent): string {
  if (event.dates.length === 0) return event.when_label;
  if (event.dates.length === 1) return formatShortDate(event.dates[0] ?? '');
  if (event.dates.length === 2) {
    return `${formatShortDate(event.dates[0] ?? '')} & ${formatShortDate(event.dates[1] ?? '')}`;
  }
  const last = event.dates[event.dates.length - 1] ?? '';
  return `${formatShortDate(event.dates[0] ?? '')} – ${formatShortDate(last)}`;
}

export function mapsSearchUrl(place: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`;
}

export function clockRange(text: string): { start: string | null; end: string | null } {
  const matches = [...text.matchAll(/\b(\d{1,2})(?:[.:](\d{2}))?\s*(am|pm)\b/gi)];
  const to24 = (hourText: string, minuteText: string | undefined, ap: string) => {
    let hour = Number(hourText) % 12;
    if (ap.toLowerCase() === 'pm') hour += 12;
    const minute = minuteText ?? '00';
    return `${String(hour).padStart(2, '0')}:${minute}`;
  };
  if (matches.length === 0) return { start: null, end: null };
  const start = to24(matches[0]?.[1] ?? '0', matches[0]?.[2], matches[0]?.[3] ?? 'am');
  const end = matches[1] ? to24(matches[1][1] ?? '0', matches[1][2], matches[1][3] ?? 'am') : null;
  if (end && end <= start) return { start, end: null };
  return { start, end };
}

export function getWeek(slug: string): NewsletterWeek | undefined {
  return getWeeks().find((week) => week.slug === slug);
}

/** Archive issue meta descriptions stay within this length. */
export const MAX_WEEK_DESCRIPTION = 155;

export function weekDescription(week: NewsletterWeek): string {
  const raw = week.meta.preview
    || `${week.meta.subject} Family events in Norfolk for children aged 0–10, ${formatWeekRange(week.meta.week_start, week.meta.week_end, week.meta.label)}.`;
  return clipWeekDescription(raw);
}

function clipWeekDescription(value: string, max = MAX_WEEK_DESCRIPTION): string {
  const text = value.replace(/\s+/g, ' ').trim();
  if (text.length <= max) return text;
  const cut = text.lastIndexOf(' ', max);
  const sliced = (cut >= 12 ? text.slice(0, cut) : text.slice(0, max)).trim().replace(/[\s,;:–—-]+$/g, '');
  const clipped = sliced.length > 0 ? sliced : text.slice(0, max).trim();
  if (/[.!?]$/.test(clipped) || clipped.length >= max) return clipped.slice(0, max);
  return `${clipped}.`;
}

function datesInWeek(event: NewsletterEvent, week: NewsletterWeek): string[] {
  return event.dates.filter((date) => date >= week.meta.week_start && date <= week.meta.week_end);
}

/**
 * Day sections for an issue. Days stay in date order.
 * A Friday-start issue lists Friday, Saturday and Sunday before "All week",
 * then Monday to Thursday. An event that runs only on those weekdays is
 * placed on its first day, not in All week.
 */
export function groupEventsByDay(week: NewsletterWeek): { allWeek: NewsletterEvent[]; days: DayGroup[] } {
  const allWeek: NewsletterEvent[] = [];
  const byDay = new Map<string, NewsletterEvent[]>();

  for (const event of week.events) {
    const placed = placeEventDates(datesInWeek(event, week));
    if (placed.kind === 'all-week') {
      allWeek.push(event);
      continue;
    }
    for (const date of placed.dates) {
      const list = byDay.get(date) ?? [];
      list.push(event);
      byDay.set(date, list);
    }
  }

  const days = [...byDay.keys()]
    .sort()
    .map((date) => ({
      date,
      label: formatDay(date),
      events: byDay.get(date) ?? [],
    }));

  return { allWeek, days };
}
