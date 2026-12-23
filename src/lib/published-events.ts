/**
 * Which events keep a page, and which still belong on a current list.
 *
 * Week files stay in src/data/weeks after the week ends. Event pages are
 * built from every event in those files (plus retained-events.json).
 * Listings call isCurrentListing and leave ended events out.
 * src/data/removed-events.json wins over both: a deliberately removed id
 * is not published again if a later week lists it.
 *
 * schema.org EventStatusType has no ended or completed value. Ended pages
 * omit eventStatus, keep the real past dates, and do not claim
 * offers.availability. See buildEventJsonLd.
 */

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const MONTHS: Record<string, number> = {
  january: 1,
  jan: 1,
  february: 2,
  feb: 2,
  march: 3,
  mar: 3,
  april: 4,
  apr: 4,
  may: 5,
  june: 6,
  jun: 6,
  july: 7,
  jul: 7,
  august: 8,
  aug: 8,
  september: 9,
  sep: 9,
  sept: 9,
  october: 10,
  oct: 10,
  november: 11,
  nov: 11,
  december: 12,
  dec: 12,
};

/** Shared with week imports so a name-only row keeps a stable /events/<id>/ URL. */
export function slugify(value: string): string {
  const slug = value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return slug || 'event';
}

function isoDate(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
  return iso;
}

/** Pull dates out of a when_label such as "Sat 28 Nov" when `dates` is empty. */
export function parseLooseDates(text: string, year: number, fallbackMonth: number): string[] {
  const found = new Set<string>();
  const withMonth =
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sep|sept|october|oct|november|nov|december|dec)\b/gi;
  for (const match of text.matchAll(withMonth)) {
    const month = MONTHS[match[2]?.toLowerCase() ?? ''];
    const iso = isoDate(year, month ?? 0, Number(match[1]));
    if (iso) found.add(iso);
  }
  if (found.size === 0) {
    const weekday = /\b(?:mon|tue|wed|thu|fri|sat|sun)\w*\s+(\d{1,2})\b/gi;
    for (const match of text.matchAll(weekday)) {
      const iso = isoDate(year, fallbackMonth, Number(match[1]));
      if (iso) found.add(iso);
    }
  }
  return [...found].sort();
}

export interface RemovedEvent {
  id: string;
  to: string;
}

/** Ids in src/data/removed-events.json. Blank ids are ignored. */
export function removedEventIds(rows: readonly { id?: string }[]): Set<string> {
  const ids = new Set<string>();
  for (const row of rows) {
    const id = (row.id ?? '').trim();
    if (id) ids.add(id);
  }
  return ids;
}

/** Drop events the owner has removed. An empty set returns the same list. */
export function omitRemovedEvents<T extends { id: string }>(events: readonly T[], removed: ReadonlySet<string>): T[] {
  if (removed.size === 0) return [...events];
  return events.filter((event) => !removed.has(event.id));
}

export function mergeIsoDates(left: readonly string[], right: readonly string[]): string[] {
  return [...new Set([...left, ...right].filter((date) => ISO_DATE.test(date)))].sort();
}

export function lastIsoDate(dates: readonly string[]): string {
  let last = '';
  for (const date of dates) {
    if (ISO_DATE.test(date) && date > last) last = date;
  }
  return last;
}

/**
 * The last listed date is before today in Europe/London.
 * An event with no dates is not marked ended here.
 */
export function eventHasEnded(dates: readonly string[], today: string): boolean {
  const last = lastIsoDate(dates);
  return last !== '' && last < today;
}

/**
 * Still belongs on a current list.
 * A date on or after today counts. With no dates, the homepage keeps the
 * row (weekEnd omitted) and /events/ keeps it only while that issue's
 * week_end has not passed.
 */
export function isCurrentListing(dates: readonly string[], today: string, weekEnd?: string): boolean {
  if (dates.some((date) => ISO_DATE.test(date) && date >= today)) return true;
  if (dates.some((date) => ISO_DATE.test(date))) return false;
  if (weekEnd === undefined) return true;
  return ISO_DATE.test(weekEnd) && weekEnd >= today;
}

export const SIMILAR_MIN = 3;
export const SIMILAR_MAX = 6;

const MATCH_TAGS = new Set(['indoor', 'outdoor', 'rainy-day', 'festive']);

export interface SimilarEvent {
  id: string;
  name: string;
  hub: string;
  area_slug: string;
  town: string;
  tags: readonly string[];
  dates: readonly string[];
}

/**
 * Upcoming events in the same area, hub, or type (indoor, outdoor,
 * rainy-day, festive). At most SIMILAR_MAX. Callers link the nearest
 * area hub when fewer than SIMILAR_MIN come back.
 */
export function similarUpcoming<T extends SimilarEvent>(event: T, upcoming: readonly T[], limit = SIMILAR_MAX): T[] {
  const wanted = event.tags.filter((tag) => MATCH_TAGS.has(tag));
  const ranked = upcoming
    .filter((other) => other.id !== event.id)
    .map((other) => {
      let score = 0;
      if (event.hub && other.hub === event.hub) score += 4;
      if (event.area_slug && other.area_slug === event.area_slug) score += 3;
      if (event.town && other.town === event.town) score += 2;
      if (wanted.some((tag) => other.tags.includes(tag))) score += 2;
      return { other, score };
    })
    .filter((item) => item.score > 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        (a.other.dates[0] ?? '9999').localeCompare(b.other.dates[0] ?? '9999') ||
        a.other.name.localeCompare(b.other.name, 'en-GB'),
    );
  return ranked.slice(0, limit).map((item) => item.other);
}

export interface AreaFallback {
  href: string;
  label: string;
}

export interface FallbackHub {
  slug: string;
  name: string;
  href: string | null;
}

export interface FallbackGuide {
  name: string;
  href: string;
  hub: string;
  town: string;
}

/** Published hub page, otherwise a guide in that hub, otherwise the areas index. */
export function nearestAreaFallback(
  event: { hub: string; town: string },
  hubs: readonly FallbackHub[],
  guides: readonly FallbackGuide[],
): AreaFallback {
  const hub = hubs.find((item) => item.slug === event.hub && item.href);
  if (hub?.href) return { href: hub.href, label: `Family days out in ${hub.name}` };
  const guide =
    guides.find((item) => item.hub === event.hub && item.town !== '' && item.town === event.town) ??
    guides.find((item) => item.hub === event.hub);
  if (guide) return { href: guide.href, label: guide.name };
  return { href: '/areas/', label: 'Browse areas of Norfolk' };
}
