/**
 * Event JSON-LD for Google. Prices, performers, and on-sale dates are
 * included only when the event record already has them. Nothing here is guessed.
 * An upcoming EventScheduled offer defaults to InStock. An ended event omits
 * eventStatus and does not claim offers.availability.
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
  /** Offer start, when the record stores validFrom. Not guessed from other dates. */
  validFrom?: string;
  /** A name, or `{ name, type?, url? }`. The venue is never used as a performer. */
  performer?: EventPerformerInput | EventPerformerInput[];
  organiser?: string;
  blurb?: string;
  caveat?: string;
  url?: string;
  availability?: string;
  /** Structured status such as SoldOut or InStock. Free text is ignored. */
  availability_status?: string;
  image?: { src?: string } | null;
}

/** Named performer. `type` omitted means PerformingGroup. `url` is an http(s) link. */
export interface EventPerformer {
  name: string;
  type?: 'Person' | 'PerformingGroup';
  url?: string;
}

export type EventPerformerInput = string | EventPerformer;

export interface EventJsonLdOptions {
  site?: string | URL;
  campaign: string;
  /** Europe/London calendar day (YYYY-MM-DD) used for offer availability. Defaults to today. */
  today?: string;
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
  /** Present on events that have not ended. Omitted once the last date has passed. */
  eventStatus?: 'https://schema.org/EventScheduled';
  url: string;
  image?: string[];
  location: {
    '@type': 'Place';
    name: string;
    address: PostalAddressJsonLd;
  };
  offers: EventOfferJsonLd;
  isAccessibleForFree: boolean;
  performer?: PerformerJsonLd | PerformerJsonLd[];
  organizer: {
    '@type': 'Organization';
    name: string;
    url: string;
  };
}

export interface PerformerJsonLd {
  '@type': 'Person' | 'PerformingGroup';
  name: string;
  url?: string;
}

export interface OptionalEventFields {
  price_from: number | null;
  on_sale_date: string;
  publish_date: string;
  validFrom: string;
  performer: EventPerformerInput[];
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
      validFrom: readSchemaDate(row, 'validFrom', warnings, label),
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
  const today = calendarDay(options.today);
  const availability = offerAvailability(event, today);
  const ended = !eventIsCurrent(event, today);
  const image = absoluteImage(event.image?.src, site);
  const description = [event.blurb, event.caveat]
    .map((part) => (part ?? '').trim())
    .filter(Boolean)
    .join(' ');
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
  const performers = performerNodes(event, options.campaign, [venue?.name, placeName]);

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
  // schema.org EventStatusType has no ended value (only Scheduled, Cancelled,
  // MovedOnline, Postponed, Rescheduled). EventCancelled would mean the event
  // did not take place. For an event that ran as scheduled, omit eventStatus
  // and let the past endDate carry that it has finished.
  if (!ended) node.eventStatus = 'https://schema.org/EventScheduled';
  if (description) node.description = description;
  if (image) node.image = [image];
  if (performers.length === 1) node.performer = performers[0];
  else if (performers.length > 1) node.performer = performers;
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

export function eventJsonLdProblems(value: unknown, label: string, expectedCampaign?: string, today?: string): string[] {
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
    const day = (today ?? '').trim();
    if (isRealIsoDate(day) && typeof event.endDate === 'string' && event.endDate) {
      const ended = event.endDate.slice(0, 10) < day;
      if (ended && offers.availability === 'https://schema.org/InStock') {
        problems.push(`${label} offers.availability claims InStock after the event ended`);
      }
      if (
        !ended &&
        offers.availability !== 'https://schema.org/InStock' &&
        offers.availability !== 'https://schema.org/SoldOut'
      ) {
        problems.push(`${label} offers.availability is missing for an event that has not ended`);
      }
    }
    if ('validFrom' in offers && (typeof offers.validFrom !== 'string' || !isSchemaDate(offers.validFrom))) {
      problems.push(`${label} offers.validFrom is not a date`);
    }
    if (typeof offers.url === 'string' && isExternalHttp(offers.url)) {
      problems.push(...trackedUrlProblems(offers.url, label, 'offers.url', expectedCampaign));
    }
  }
  if ('performer' in event && event.performer != null) {
    const performers = Array.isArray(event.performer) ? event.performer : [event.performer];
    if (performers.length === 0) problems.push(`${label} performer is empty`);
    for (const performer of performers) {
      const row = asRecord(performer);
      if ((row['@type'] !== 'Person' && row['@type'] !== 'PerformingGroup') || typeof row.name !== 'string' || !row.name.trim()) {
        problems.push(`${label} performer is not a Person or PerformingGroup`);
      }
      if ('url' in row) {
        if (typeof row.url !== 'string' || !httpUrl(row.url)) problems.push(`${label} performer url is not a link`);
        else if (isExternalHttp(row.url)) problems.push(...trackedUrlProblems(row.url, label, 'performer.url', expectedCampaign));
      }
    }
  }
  const statusDay = calendarDay(today);
  const statusEnded = typeof event.endDate === 'string' && event.endDate.slice(0, 10) < statusDay;
  if (statusEnded) {
    if (event.eventStatus != null) {
      problems.push(`${label} ended events should omit eventStatus`);
    }
  } else if (event.eventStatus !== 'https://schema.org/EventScheduled') {
    problems.push(`${label} eventStatus is missing`);
  }
  if (event.eventAttendanceMode !== 'https://schema.org/OfflineEventAttendanceMode') {
    problems.push(`${label} eventAttendanceMode is missing`);
  }
  if ('image' in event && event.image != null) {
    const images = Array.isArray(event.image) ? event.image : [event.image];
    if (images.length === 0 || images.some((image) => typeof image !== 'string' || !SELF_HOSTED_IMAGE.test(image))) {
      problems.push(`${label} image is not a self-hosted absolute URL`);
    }
  }
  if (mentionsFounderName(event)) problems.push(`${label} includes the founder name`);
  return problems;
}

function trackedUrlProblems(url: string, label: string, field: string, expectedCampaign?: string): string[] {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return [`${label} ${field} is not a URL`];
  }
  const problems: string[] = [];
  if (parsed.searchParams.get('utm_source') !== 'littleweekender') problems.push(`${label} ${field} is missing utm_source`);
  if (parsed.searchParams.get('utm_medium') !== 'website') problems.push(`${label} ${field} is missing utm_medium`);
  const campaign = parsed.searchParams.get('utm_campaign');
  if (!campaign) problems.push(`${label} ${field} is missing utm_campaign`);
  else if (expectedCampaign && campaign !== expectedCampaign) {
    problems.push(`${label} ${field} campaign is ${campaign}, expected ${expectedCampaign}`);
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

function performerNodes(event: EventJsonLdSource, campaign: string, extraBanned: Array<string | undefined>): PerformerJsonLd[] {
  const source = Array.isArray(event.performer) ? event.performer : event.performer ? [event.performer] : [];
  const banned = new Set(
    [event.place, event.area, event.area_label, event.organiser, ...extraBanned]
      .map((value) => (value ?? '').trim().toLowerCase())
      .filter(Boolean),
  );
  const nodes: PerformerJsonLd[] = [];
  for (const value of source) {
    const parsed = performerValue(value);
    if (!parsed || banned.has(parsed.name.toLowerCase())) continue;
    if (nodes.some((existing) => existing.name.toLowerCase() === parsed.name.toLowerCase())) continue;
    const node: PerformerJsonLd = {
      '@type': parsed.type === 'Person' ? 'Person' : 'PerformingGroup',
      name: parsed.name,
    };
    const url = parsed.url ? httpUrl(parsed.url) : '';
    if (url) node.url = isExternalHttp(url) ? withUtm(url, campaign) : url;
    nodes.push(node);
  }
  return nodes;
}

function performerValue(value: EventPerformerInput): EventPerformer | null {
  if (typeof value === 'string') {
    const name = value.trim();
    return name ? { name } : null;
  }
  if (!value || typeof value !== 'object') return null;
  const name = value.name.trim();
  if (!name) return null;
  const performer: EventPerformer = { name };
  const type = performerType(value.type);
  if (type) performer.type = type;
  const url = value.url ? httpUrl(value.url) : '';
  if (url) performer.url = url;
  return performer;
}

function realOrganiser(value: string | undefined): string {
  const name = (value ?? '').trim();
  if (!name || /^organisers?$/i.test(name)) return '';
  return name;
}

function offerValidFrom(event: EventJsonLdSource): string {
  for (const value of [event.validFrom, event.on_sale_date, event.publish_date]) {
    if (value && isSchemaDate(value)) return value.length === 10 ? value : normalizeDateTime(value);
  }
  return '';
}

/** Europe/London calendar day, YYYY-MM-DD. */
export function londonCalendarDate(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

function calendarDay(value: string | undefined): string {
  const text = (value ?? '').trim();
  return isRealIsoDate(text) ? text : londonCalendarDate();
}

const SOLD_OUT = 'https://schema.org/SoldOut';
const IN_STOCK = 'https://schema.org/InStock';

/**
 * SoldOut when the record says the whole event is sold out.
 * InStock for an EventScheduled date that has not passed.
 * An ended event never claims InStock.
 */
function offerAvailability(event: EventJsonLdSource, today: string): string {
  const explicit = schemaAvailability(event.availability_status) || schemaAvailability(event.availability);
  if (explicit === SOLD_OUT) return SOLD_OUT;
  if (!eventIsCurrent(event, today)) return '';
  return IN_STOCK;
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

function readSchemaDate(
  row: Record<string, unknown>,
  key: 'on_sale_date' | 'publish_date' | 'validFrom',
  warnings: string[],
  label: string,
): string {
  if (!hasValue(row, key)) return '';
  const text = typeof row[key] === 'string' ? row[key].trim() : '';
  if (isSchemaDate(text)) return text.length === 10 ? text : normalizeDateTime(text);
  warnings.push(`${label} ${key} is not a date; left it out.`);
  return '';
}

function readPerformers(row: Record<string, unknown>, warnings: string[], label: string): EventPerformerInput[] {
  if (!hasValue(row, 'performer')) return [];
  const source = Array.isArray(row.performer) ? row.performer : [row.performer];
  const performers: EventPerformerInput[] = [];
  let invalid = false;
  let badType = false;
  let badUrl = false;
  for (const item of source) {
    const parsed = readPerformerEntry(item);
    if (!parsed) {
      invalid = true;
      continue;
    }
    if (parsed.badType) badType = true;
    if (parsed.badUrl) badUrl = true;
    performers.push(parsed.value);
  }
  if (invalid) warnings.push(`${label} performer has an entry that is not a name; left that entry out.`);
  if (badType) warnings.push(`${label} performer type is not Person or PerformingGroup; left the type out.`);
  if (badUrl) warnings.push(`${label} performer url is not a link; left it out.`);
  return performers;
}

function readPerformerEntry(item: unknown): { value: EventPerformerInput; badType: boolean; badUrl: boolean } | null {
  if (typeof item === 'string') {
    const name = item.trim();
    return name ? { value: name, badType: false, badUrl: false } : null;
  }
  if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
  const record = item as Record<string, unknown>;
  const name = typeof record.name === 'string' ? record.name.trim() : '';
  if (!name) return null;
  let badType = false;
  let badUrl = false;
  const typeSource = record.type ?? record['@type'];
  const type = typeSource == null || typeSource === '' ? '' : performerType(typeof typeSource === 'string' ? typeSource : '');
  if (typeSource != null && typeSource !== '' && !type) badType = true;
  let url = '';
  if (hasValue(record, 'url')) {
    url = typeof record.url === 'string' ? httpUrl(record.url) : '';
    if (!url) badUrl = true;
  }
  if (type === 'Person' || url) {
    const performer: EventPerformer = { name };
    if (type === 'Person') performer.type = 'Person';
    if (url) performer.url = url;
    return { value: performer, badType, badUrl };
  }
  return { value: name, badType, badUrl };
}

function performerType(value: string | undefined): 'Person' | 'PerformingGroup' | '' {
  const key = (value ?? '').trim().toLowerCase().replace(/[\s_-]+/g, '');
  if (key === 'person' || key === 'https://schema.org/person') return 'Person';
  if (
    key === 'performinggroup' ||
    key === 'musicgroup' ||
    key === 'https://schema.org/performinggroup' ||
    key === 'https://schema.org/musicgroup'
  ) {
    return 'PerformingGroup';
  }
  return '';
}

function httpUrl(value: string): string {
  try {
    const url = new URL(value.trim());
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.href;
  } catch {
    return '';
  }
  return '';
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

/** St James is a Norwich street and church name, not the founder. */
function mentionsFounderName(value: unknown): boolean {
  const text = JSON.stringify(value).replace(/\b(?:st\.?|saint)\s+james(?:'s|’s)?\b/gi, ' ');
  return /\bjames(?:\s+palmer)?\b/i.test(text);
}

function nonEmpty(value: unknown): boolean {
  if (typeof value === 'string') return value.trim() !== '';
  return value != null && typeof value === 'object';
}
