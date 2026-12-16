/**
 * Event JSON-LD for Google. Prices, performers, and on-sale dates are
 * included only when the event record already has them. Nothing here is guessed.
 */
import { withUtm } from './externalLinks.ts';
import { resolveVenue } from '../data/venues.ts';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const LOCAL_IMAGE = /^\/event-images\/[a-z0-9]+(?:-[a-z0-9]+)*\.webp$/;
const SELF_HOSTED_IMAGE = /^https:\/\/littleweekender\.co\.uk\/event-images\/[a-z0-9]+(?:-[a-z0-9]+)*\.webp$/;
const TIME_OF_DAY = String.raw`\b(\d{1,2})(?:[.:](\d{2}))?\s*(am|pm)\b`;
const EXPLICIT_RANGE = String.raw`(\d{1,2})(?:[.:](\d{2}))?\s*(am|pm)\s*[\u2013\u2014-]\s*(\d{1,2})(?:[.:](\d{2}))?\s*(am|pm)`;
const SHARED_RANGE = String.raw`(\d{1,2})(?:[.:](\d{2}))?\s*[\u2013\u2014-]\s*(\d{1,2})(?:[.:](\d{2}))?\s*(am|pm)`;

export interface EventJsonLdSource {
  id: string;
  name: string;
  dates: string[];
  when_label?: string;
  times?: string;
  place?: string;
  area?: string;
  area_label?: string;
  town?: string;
  price?: string;
  price_band?: string;
  price_tier?: string;
  price_from?: number | null;
  on_sale_date?: string;
  publish_date?: string;
  performer?: string | string[];
  organiser?: string;
  blurb?: string;
  caveat?: string;
  url?: string;
  availability?: string;
  /** Structured status such as SoldOut or InStock. Free text is ignored. */
  availability_status?: string;
  image?: { src?: string } | null;
}

export interface EventJsonLdOptions {
  site?: string | URL;
  campaign: string;
}

export interface PostalAddressJsonLd {
  '@type': 'PostalAddress';
  addressCountry: 'GB';
  addressRegion: 'Norfolk';
  addressLocality?: string;
}

export interface EventOfferJsonLd {
  '@type': 'Offer' | 'AggregateOffer';
  priceCurrency: 'GBP';
  url: string;
  price?: number;
  lowPrice?: number;
  highPrice?: number;
  validFrom?: string;
  availability?: string;
}

export interface EventJsonLd {
  '@type': 'Event';
  name: string;
  description?: string;
  startDate: string;
  endDate: string;
  eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode';
  eventStatus: 'https://schema.org/EventScheduled';
  url: string;
  image?: string[];
  location: {
    '@type': 'Place';
    name: string;
    address: PostalAddressJsonLd;
  };
  offers: EventOfferJsonLd;
  isAccessibleForFree: boolean;
  performer?: PerformingGroup | PerformingGroup[];
  organizer: {
    '@type': 'Organization';
    name: string;
    url: string;
  };
}

interface PerformingGroup {
  '@type': 'PerformingGroup';
  name: string;
}

export interface OptionalEventFields {
  price_from: number | null;
  on_sale_date: string;
  publish_date: string;
  performer: string[];
  organiser: string;
}

interface ClockRange {
  start: string;
  end: string;
}

export function readOptionalEventFields(
  raw: object,
  label = 'event',
): { fields: OptionalEventFields; warnings: string[] } {
  const row = raw as Record<string, unknown>;
  const warnings: string[] = [];
  return {
    fields: {
      price_from: readPriceFrom(row, warnings, label),
      on_sale_date: readSchemaDate(row, 'on_sale_date', warnings, label),
      publish_date: readSchemaDate(row, 'publish_date', warnings, label),
      performer: readPerformers(row, warnings, label),
      organiser: readOrganiser(row, warnings, label),
    },
    warnings,
  };
}

export function isFreeEvent(event: Pick<EventJsonLdSource, 'price' | 'price_band' | 'price_tier'>): boolean {
  if (event.price_tier === 'free') return true;
  if ((event.price_band ?? '').trim().toLowerCase() === 'free') return true;
  return /^free\b/i.test((event.price ?? '').trim());
}

export interface PublicPrice {
  price: number | null;
  lowPrice: number | null;
  highPrice: number | null;
}

const PRICE_RANGE = /£\s*(\d+(?:\.\d{1,2})?)\s*[–—-]\s*£?\s*(\d+(?:\.\d{1,2})?)/;
const FEE_NOTE =
  /\b(?:incl\.?|including|plus)\s+£\s*\d+(?:\.\d{1,2})?\s+[^.;)]*?\b(?:levy|levies|booking fee|booking fees|transaction fee|service charge)\b/gi;

/**
 * The advertised price, ignoring amounts tucked into notes such as
 * "(incl. £2 venue levy)". A £21–£27 range is lowPrice/highPrice.
 */
export function publicPrice(text: string): PublicPrice {
  const stripped = stripPriceNotes(text);
  const amounts = poundAmounts(stripped);
  const range = stripped.match(PRICE_RANGE);
  if (range) {
    const low = roundMoney(Math.min(Number(range[1]), Number(range[2])));
    const high = roundMoney(Math.max(Number(range[1]), Number(range[2])));
    const extras = amounts.filter((amount) => amount !== low && amount !== high);
    if (extras.length === 0 && low !== high) return { price: null, lowPrice: low, highPrice: high };
  }
  if (amounts.length === 0) return { price: null, lowPrice: null, highPrice: null };
  return { price: Math.min(...amounts), lowPrice: null, highPrice: null };
}

/** Lowest advertised amount, for callers that need one number. A range uses its lowPrice. */
export function mainPriceAmount(text: string): number | null {
  const parsed = publicPrice(text);
  if (parsed.price != null) return parsed.price;
  if (parsed.lowPrice != null) return parsed.lowPrice;
  return null;
}

/** 0 when the event is free, a stored or parsed number when we have one, otherwise null. */
export function numericOfferPrice(event: Pick<EventJsonLdSource, 'price' | 'price_band' | 'price_tier' | 'price_from'>): number | null {
  const priced = offerPrice(event);
  if (priced.price != null) return priced.price;
  if (priced.lowPrice != null) return priced.lowPrice;
  return null;
}

export function eventSchedule(
  event: Pick<EventJsonLdSource, 'dates' | 'when_label' | 'times'>,
): { startDate: string; endDate: string } | null {
  const dates = [...(event.dates ?? [])].filter(isRealIsoDate).sort();
  if (dates.length === 0) return null;
  const first = dates[0] ?? '';
  const last = dates[dates.length - 1] ?? first;
  const range = unambiguousRange(`${event.when_label ?? ''}\n${event.times ?? ''}`);
  if (!range) return { startDate: first, endDate: last };
  return {
    startDate: `${first}T${range.start}:00`,
    endDate: `${last}T${range.end}:00`,
  };
}

export function eventIsCurrent(
  event: Pick<EventJsonLdSource, 'dates' | 'when_label' | 'times'>,
  today: string,
): boolean {
  const schedule = eventSchedule(event);
  if (!schedule) return false;
  return schedule.endDate.slice(0, 10) >= today;
}

export function buildEventJsonLd(event: EventJsonLdSource, options: EventJsonLdOptions): EventJsonLd | null {
  const schedule = eventSchedule(event);
  if (!schedule || !event.name.trim()) return null;

  const site = options.site ?? 'https://littleweekender.co.uk';
  const pageUrl = new URL(`/events/${event.id}/`, site).href;
  const official = event.url ? withUtm(event.url, options.campaign) : pageUrl;
  const priced = offerPrice(event);
  const validFrom = offerValidFrom(event);
  const availability = schemaAvailability(event.availability_status) || schemaAvailability(event.availability);
  const image = absoluteImage(event.image?.src, site);
  const description = [event.blurb, event.caveat]
    .map((part) => (part ?? '').trim())
    .filter(Boolean)
    .join(' ');
  const performers = performerNames(event);
  const venue = resolveVenue([event.place, event.area, event.name].filter((part): part is string => Boolean(part?.trim())));
  const locality = (venue?.town || event.town || '').trim();
  const address: PostalAddressJsonLd = {
    '@type': 'PostalAddress',
    addressCountry: 'GB',
    addressRegion: 'Norfolk',
  };
  if (locality) address.addressLocality = locality;
  const placeName = (venue?.name || event.place || event.area_label || event.area || 'Norfolk').trim();
  const organiserName =
    realOrganiser(event.organiser) || venue?.name || (event.place || '').trim() || (event.area || '').trim() || placeName;

  const offers: EventOfferJsonLd = {
    '@type': priced.lowPrice != null && priced.highPrice != null ? 'AggregateOffer' : 'Offer',
    priceCurrency: 'GBP',
    url: official,
  };
  if (priced.lowPrice != null && priced.highPrice != null) {
    offers.lowPrice = priced.lowPrice;
    offers.highPrice = priced.highPrice;
  } else if (priced.price !== null) offers.price = priced.price;
  if (validFrom) offers.validFrom = validFrom;
  if (availability) offers.availability = availability;

  const node: EventJsonLd = {
    '@type': 'Event',
    name: event.name,
    startDate: schedule.startDate,
    endDate: schedule.endDate,
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    // schema.org EventStatusType has no completed/ended value. EventCancelled
    // would mean the event did not take place. A past endDate on EventScheduled
    // is the valid way to say it happened.
    eventStatus: 'https://schema.org/EventScheduled',
    url: pageUrl,
    location: {
      '@type': 'Place',
      name: placeName,
      address,
    },
    offers,
    isAccessibleForFree: isFreeEvent(event),
    organizer: {
      '@type': 'Organization',
      name: organiserName,
      url: official,
    },
  };
  if (description) node.description = description;
  if (image) node.image = [image];
  if (performers.length === 1) node.performer = { '@type': 'PerformingGroup', name: performers[0] ?? '' };
  else if (performers.length > 1) node.performer = performers.map((name) => ({ '@type': 'PerformingGroup', name }));
  return node;
}

export function eventJsonLdDocument(
  event: EventJsonLdSource,
  options: EventJsonLdOptions,
): ({ '@context': 'https://schema.org' } & EventJsonLd) | null {
  const node = buildEventJsonLd(event, options);
  if (!node) return null;
  return { '@context': 'https://schema.org', ...node };
}

export function eventsLinkedInText<T extends { id: string; url?: string }>(text: string, events: readonly T[]): T[] {
  const keys = new Set<string>();
  for (const match of text.matchAll(/https?:\/\/[^\s"'<>)]+/gi)) {
    const key = canonicalUrlKey(match[0].replace(/[.,;]+$/, ''));
    if (key) keys.add(key);
  }
  const seen = new Set<string>();
  const linked: T[] = [];
  for (const event of events) {
    const key = canonicalUrlKey(event.url ?? '');
    if (!key || !keys.has(key) || seen.has(event.id)) continue;
    seen.add(event.id);
    linked.push(event);
  }
  return linked;
}

export function withEventNodes<T extends Record<string, unknown>>(
  jsonLd: T,
  events: readonly EventJsonLdSource[],
  options: EventJsonLdOptions,
): T | { '@context': 'https://schema.org'; '@graph': unknown[] } {
  const nodes = events
    .map((event) => buildEventJsonLd(event, options))
    .filter((node): node is EventJsonLd => node !== null);
  if (nodes.length === 0) return jsonLd;
  if (Array.isArray(jsonLd['@graph'])) {
    return { ...jsonLd, '@graph': [...jsonLd['@graph'], ...nodes] };
  }
  const { '@context': _context, ...rest } = jsonLd;
  return {
    '@context': 'https://schema.org',
    '@graph': [rest, ...nodes],
  };
}

export function eventNodesFromHtml(html: string): { nodes: unknown[]; errors: string[] } {
  const nodes: unknown[] = [];
  const errors: string[] = [];
  const scripts = html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi);
  let index = 0;
  for (const match of scripts) {
    index += 1;
    try {
      collectEvents(JSON.parse(match[1] ?? ''), nodes);
    } catch {
      errors.push(`JSON-LD script ${index} is not valid JSON`);
    }
  }
  return { nodes, errors };
}

export function eventJsonLdProblems(value: unknown, label: string, expectedCampaign?: string): string[] {
  if (!value || typeof value !== 'object') return [`${label} is not an object`];
  const event = value as Record<string, unknown>;
  const problems: string[] = [];
  if (typeof event.name !== 'string' || !event.name.trim()) problems.push(`${label} is missing name`);
  if (typeof event.startDate !== 'string' || !event.startDate) problems.push(`${label} is missing startDate`);
  if (typeof event.endDate !== 'string' || !event.endDate) problems.push(`${label} is missing endDate`);
  if (typeof event.startDate === 'string' && typeof event.endDate === 'string') {
    if (event.startDate.includes('T') !== event.endDate.includes('T')) {
      problems.push(`${label} startDate and endDate use different formats`);
    }
    if (event.endDate.slice(0, 10) < event.startDate.slice(0, 10)) {
      problems.push(`${label} endDate is before startDate`);
    }
  }
  const location = asRecord(event.location);
  const address = asRecord(location.address);
  if (location['@type'] !== 'Place' || address['@type'] !== 'PostalAddress') {
    problems.push(`${label} is missing a Place location with a PostalAddress`);
  } else {
    if (address.addressCountry !== 'GB') problems.push(`${label} addressCountry is not GB`);
    if (address.addressRegion !== 'Norfolk') problems.push(`${label} addressRegion is not Norfolk`);
  }
  const organizer = asRecord(event.organizer);
  if (organizer['@type'] !== 'Organization' || !nonEmpty(organizer.name) || typeof organizer.url !== 'string' || !organizer.url) {
    problems.push(`${label} is missing an organizer`);
  }
  const offers = asRecord(event.offers);
  if (event.offers == null || Array.isArray(event.offers)) {
    problems.push(`${label} is missing offers`);
  } else {
    if (offers.priceCurrency !== 'GBP') problems.push(`${label} is missing offers.priceCurrency GBP`);
    if (typeof offers.url !== 'string' || !offers.url) problems.push(`${label} is missing offers.url`);
    if ('price' in offers && (typeof offers.price !== 'number' || !Number.isFinite(offers.price))) {
      problems.push(`${label} offers.price is not a number`);
    }
    if ('lowPrice' in offers || 'highPrice' in offers) {
      if (
        typeof offers.lowPrice !== 'number' ||
        typeof offers.highPrice !== 'number' ||
        !Number.isFinite(offers.lowPrice) ||
        !Number.isFinite(offers.highPrice) ||
        offers.highPrice < offers.lowPrice
      ) {
        problems.push(`${label} offer range is not a lowPrice/highPrice pair`);
      }
    }
    if (
      'availability' in offers &&
      offers.availability !== 'https://schema.org/SoldOut' &&
      offers.availability !== 'https://schema.org/InStock'
    ) {
      problems.push(`${label} offers.availability is not a structured status`);
    }
    if (typeof offers.url === 'string' && isExternalHttp(offers.url)) {
      problems.push(...offerUrlProblems(offers.url, label, expectedCampaign));
    }
  }
  if (event.eventStatus !== 'https://schema.org/EventScheduled') problems.push(`${label} eventStatus is missing`);
  if (event.eventAttendanceMode !== 'https://schema.org/OfflineEventAttendanceMode') {
    problems.push(`${label} eventAttendanceMode is missing`);
  }
  if ('image' in event && event.image != null) {
    const images = Array.isArray(event.image) ? event.image : [event.image];
    if (images.length === 0 || images.some((image) => typeof image !== 'string' || !SELF_HOSTED_IMAGE.test(image))) {
      problems.push(`${label} image is not a self-hosted absolute URL`);
    }
  }
  if (/\bjames(?:\s+palmer)?\b/i.test(JSON.stringify(event))) problems.push(`${label} includes the founder name`);
  return problems;
}

function offerUrlProblems(url: string, label: string, expectedCampaign?: string): string[] {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return [`${label} offers.url is not a URL`];
  }
  const problems: string[] = [];
  if (parsed.searchParams.get('utm_source') !== 'littleweekender') problems.push(`${label} offers.url is missing utm_source`);
  if (parsed.searchParams.get('utm_medium') !== 'website') problems.push(`${label} offers.url is missing utm_medium`);
  const campaign = parsed.searchParams.get('utm_campaign');
  if (!campaign) problems.push(`${label} offers.url is missing utm_campaign`);
  else if (expectedCampaign && campaign !== expectedCampaign) {
    problems.push(`${label} offers.url campaign is ${campaign}, expected ${expectedCampaign}`);
  }
  return problems;
}

function collectEvents(value: unknown, nodes: unknown[]): void {
  if (Array.isArray(value)) {
    for (const item of value) collectEvents(item, nodes);
    return;
  }
  const record = asRecord(value);
  if (Object.keys(record).length === 0) return;
  const type = record['@type'];
  const types = Array.isArray(type) ? type : [type];
  if (types.includes('Event')) nodes.push(record);
  if (Array.isArray(record['@graph'])) collectEvents(record['@graph'], nodes);
}

function performerNames(event: EventJsonLdSource): string[] {
  const source = Array.isArray(event.performer) ? event.performer : event.performer ? [event.performer] : [];
  const banned = new Set(
    [event.place, event.area, event.area_label, event.organiser]
      .map((value) => (value ?? '').trim().toLowerCase())
      .filter(Boolean),
  );
  const names: string[] = [];
  for (const value of source) {
    const name = value.trim();
    if (!name || banned.has(name.toLowerCase())) continue;
    if (!names.some((existing) => existing.toLowerCase() === name.toLowerCase())) names.push(name);
  }
  return names;
}

function realOrganiser(value: string | undefined): string {
  const name = (value ?? '').trim();
  if (!name || /^organisers?$/i.test(name)) return '';
  return name;
}

function offerValidFrom(event: EventJsonLdSource): string {
  for (const value of [event.on_sale_date, event.publish_date]) {
    if (value && isSchemaDate(value)) return value;
  }
  return '';
}

const STRUCTURED_SOLD_OUT =
  /^(?:https:\/\/schema\.org\/soldout|(?:fully |entirely |completely )?sold[\s_-]?out|out[\s_-]?of[\s_-]?stock)\.?$/i;
const STRUCTURED_IN_STOCK = /^(?:https:\/\/schema\.org\/instock|in[\s_-]?stock|on[\s_-]?sale)\.?$/i;

/**
 * SoldOut only when the value is an explicit whole-event status.
 * A sentence that mentions some performances or sessions is not a status,
 * so availability is left off the offer. InStock is the same idea for on sale.
 */
export function schemaAvailability(value: string | undefined): string {
  const text = (value ?? '').trim();
  if (!text || text.length > 48) return '';
  if (STRUCTURED_SOLD_OUT.test(text)) return 'https://schema.org/SoldOut';
  if (STRUCTURED_IN_STOCK.test(text)) return 'https://schema.org/InStock';
  return '';
}

function offerPrice(event: Pick<EventJsonLdSource, 'price' | 'price_band' | 'price_tier' | 'price_from'>): PublicPrice {
  if (isFreeEvent(event)) return { price: 0, lowPrice: null, highPrice: null };
  if (typeof event.price_from === 'number' && Number.isFinite(event.price_from) && event.price_from >= 0) {
    return { price: roundMoney(event.price_from), lowPrice: null, highPrice: null };
  }
  return publicPrice(event.price ?? '');
}

function stripPriceNotes(text: string): string {
  let current = text;
  let previous = '';
  while (current !== previous) {
    previous = current;
    current = current.replace(/\([^()]*\)/g, ' ');
  }
  return current.replace(FEE_NOTE, ' ').replace(/\s+/g, ' ').trim();
}

function poundAmounts(text: string): number[] {
  return [...text.matchAll(/£\s*(\d+(?:\.\d{1,2})?)/g)].map((match) => roundMoney(Number(match[1])));
}

function absoluteImage(src: string | undefined, site: string | URL): string | null {
  if (!src || !LOCAL_IMAGE.test(src)) return null;
  const absolute = new URL(src, site).href;
  return SELF_HOSTED_IMAGE.test(absolute) ? absolute : null;
}

function unambiguousRange(text: string): ClockRange | null {
  const ranges = clockRanges(text);
  const unique = [...new Map(ranges.map((range) => [`${range.start}/${range.end}`, range])).values()];
  if (unique.length !== 1) return null;
  const range = unique[0];
  if (!range) return null;
  const clocks = allClocks(text);
  if (clocks.some((clock) => clock < range.start || clock > range.end)) return null;
  return range;
}

function clockRanges(text: string): ClockRange[] {
  const ranges: ClockRange[] = [];
  const covered: Array<[number, number]> = [];
  for (const match of text.matchAll(new RegExp(EXPLICIT_RANGE, 'gi'))) {
    const start = to24(match[1] ?? '0', match[2], match[3] ?? 'am');
    const end = to24(match[4] ?? '0', match[5], match[6] ?? 'am');
    if (end > start) ranges.push({ start, end });
    const at = match.index ?? 0;
    covered.push([at, at + match[0].length]);
  }
  for (const match of text.matchAll(new RegExp(SHARED_RANGE, 'gi'))) {
    const at = match.index ?? 0;
    const until = at + match[0].length;
    if (covered.some(([start, end]) => at < end && until > start)) continue;
    const meridiem = match[5] ?? 'am';
    const end = to24(match[3] ?? '0', match[4], meridiem);
    const same = to24(match[1] ?? '0', match[2], meridiem);
    const other = to24(match[1] ?? '0', match[2], meridiem.toLowerCase() === 'pm' ? 'am' : 'pm');
    const start = same < end ? same : other;
    if (start < end) ranges.push({ start, end });
  }
  return ranges;
}

function allClocks(text: string): string[] {
  return [...text.matchAll(new RegExp(TIME_OF_DAY, 'gi'))].map((match) => to24(match[1] ?? '0', match[2], match[3] ?? 'am'));
}

function to24(hourText: string, minuteText: string | undefined, meridiem: string): string {
  let hour = Number(hourText) % 12;
  if (meridiem.toLowerCase() === 'pm') hour += 12;
  const minute = (minuteText ?? '00').padStart(2, '0');
  return `${String(hour).padStart(2, '0')}:${minute}`;
}

function readPriceFrom(row: Record<string, unknown>, warnings: string[], label: string): number | null {
  if (!hasValue(row, 'price_from')) return null;
  const value = row.price_from;
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return roundMoney(value);
  if (typeof value === 'string') {
    const text = value.trim();
    if (/^(free|0+)$/i.test(text)) return 0;
    if (/^\d+(?:\.\d{1,2})?$/.test(text)) return Number(text);
    const pounds = text.match(/^£\s*(\d+(?:\.\d{1,2})?)$/);
    if (pounds) return Number(pounds[1]);
  }
  warnings.push(`${label} price_from is not a number; left it out.`);
  return null;
}

function readSchemaDate(row: Record<string, unknown>, key: 'on_sale_date' | 'publish_date', warnings: string[], label: string): string {
  if (!hasValue(row, key)) return '';
  const text = typeof row[key] === 'string' ? row[key].trim() : '';
  if (isSchemaDate(text)) return text.length === 10 ? text : normalizeDateTime(text);
  warnings.push(`${label} ${key} is not a date; left it out.`);
  return '';
}

function readPerformers(row: Record<string, unknown>, warnings: string[], label: string): string[] {
  if (!hasValue(row, 'performer')) return [];
  const source = Array.isArray(row.performer) ? row.performer : [row.performer];
  const names: string[] = [];
  let invalid = false;
  for (const item of source) {
    if (typeof item === 'string' && item.trim()) names.push(item.trim());
    else invalid = true;
  }
  if (invalid) warnings.push(`${label} performer has an entry that is not a name; left that entry out.`);
  return names;
}

function readOrganiser(row: Record<string, unknown>, warnings: string[], label: string): string {
  const key = hasValue(row, 'organiser') ? 'organiser' : hasValue(row, 'organizer') ? 'organizer' : '';
  if (!key) return '';
  const value = row[key];
  if (typeof value === 'string' && value.trim()) return value.trim();
  warnings.push(`${label} ${key} is not a name; left it out.`);
  return '';
}

function hasValue(row: Record<string, unknown>, key: string): boolean {
  if (!Object.prototype.hasOwnProperty.call(row, key)) return false;
  const value = row[key];
  return value != null && value !== '';
}

function isSchemaDate(value: string): boolean {
  if (isRealIsoDate(value)) return true;
  const match = value.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!match || !isRealIsoDate(match[1] ?? '')) return false;
  const hour = Number(match[2]);
  const minute = Number(match[3]);
  const second = Number(match[4] ?? '0');
  return hour <= 23 && minute <= 59 && second <= 59;
}

function normalizeDateTime(value: string): string {
  const match = value.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::(\d{2}))?$/);
  if (!match) return value;
  return `${match[1]}T${match[2]}:${match[3] ?? '00'}`;
}

function isRealIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, (month ?? 1) - 1, day ?? 1));
  return date.getUTCFullYear() === year && date.getUTCMonth() === (month ?? 1) - 1 && date.getUTCDate() === day;
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function canonicalUrlKey(value: string): string {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    const path = url.pathname.replace(/\/+$/, '') || '/';
    return `${host}${path}`.toLowerCase();
  } catch {
    return '';
  }
}

function isExternalHttp(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    return host !== 'littleweekender.co.uk';
  } catch {
    return false;
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>;
  return {};
}

function nonEmpty(value: unknown): boolean {
  if (typeof value === 'string') return value.trim() !== '';
  return value != null && typeof value === 'object';
}
