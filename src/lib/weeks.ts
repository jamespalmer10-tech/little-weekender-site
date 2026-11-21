/**
 * Weekly issues live in src/data/weeks as the newsletter JSON export.
 * Pages only talk to this file. A later Supabase table can replace the
 * file read inside getWeeks() and leave the components alone.
 *
 * excluded, blockers, and each event's evidence are dropped here and
 * must not be rendered.
 */

export interface NewsletterEvent {
  id: string;
  area: string;
  emoji: string;
  colour: string;
  accent: string;
  name: string;
  when_label: string;
  dates: string[];
  times: string;
  place: string;
  price: string;
  price_band: string;
  ages: string;
  booking: string;
  availability: string;
  blurb: string;
  caveat: string;
  url: string;
}

export interface WeekMeta {
  week_start: string;
  week_end: string;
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
  { colour: '#FFE7A3', accent: '#E2557A' },
  { colour: '#FFE0E6', accent: '#E2557A' },
  { colour: '#D9F2E6', accent: '#1F6B52' },
  { colour: '#E6E0FF', accent: '#3B2A4A' },
];

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const HEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

const weekFiles = import.meta.glob('../data/weeks/*.json', {
  eager: true,
  import: 'default',
}) as Record<string, unknown>;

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

function slugify(value: string): string {
  const slug = value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return slug || 'event';
}

function normalizeEvent(raw: unknown, index: number): NewsletterEvent | null {
  if (typeof raw === 'string') {
    const name = raw.trim();
    if (!name) return null;
    const palette = PALETTE[index % PALETTE.length];
    return {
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
      ages: '',
      booking: '',
      availability: '',
      blurb: '',
      caveat: '',
      url: '',
    };
  }

  const row = asRecord(raw);
  const name = asString(row.name) || asString(row.title);
  if (!name) return null;
  const palette = PALETTE[index % PALETTE.length];

  return {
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
    ages: asString(row.ages) || asString(row.age_range) || asString(row.age),
    booking: asString(row.booking),
    availability: asString(row.availability),
    blurb: asString(row.blurb) || asString(row.description) || asString(row.summary),
    caveat: asString(row.caveat),
    url: safeUrl(row.url) || safeUrl(row.link),
  };
}

export function addDays(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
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

export function formatWeekRange(start: string, end: string): string {
  const [startYear, startMonth, startDay] = start.split('-').map(Number);
  const [endYear, endMonth, endDay] = end.split('-').map(Number);
  const startDate = new Date(Date.UTC(startYear, startMonth - 1, startDay));
  const endDate = new Date(Date.UTC(endYear, endMonth - 1, endDay));
  const month = new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone: 'UTC' });
  const sameMonth = startYear === endYear && startMonth === endMonth;

  if (sameMonth) {
    return `${startDay}–${endDay} ${month.format(endDate)} ${endYear}`;
  }
  if (startYear === endYear) {
    return `${startDay} ${month.format(startDate)} – ${endDay} ${month.format(endDate)} ${endYear}`;
  }
  return `${formatDay(start)} ${startYear} – ${formatDay(end)} ${endYear}`;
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

  const events = (Array.isArray(file.events) ? file.events : [])
    .map((item, index) => normalizeEvent(item, index))
    .filter((item): item is NewsletterEvent => item !== null);

  const also = (Array.isArray(file.also_this_week) ? file.also_this_week : [])
    .map((item, index) => normalizeEvent(item, index))
    .filter((item): item is NewsletterEvent => item !== null);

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
 * The week whose Monday–Sunday window contains today in Europe/London.
 * If none does, the most recent week (latest Monday).
 */
export function getCurrentWeek(now = new Date()): NewsletterWeek | null {
  const weeks = getWeeks();
  if (weeks.length === 0) return null;
  const today = londonISODate(now);
  const containing = weeks.find((week) => week.meta.week_start <= today && today <= week.meta.week_end);
  return containing ?? weeks[weeks.length - 1];
}

/** Events for the current week. Same list the homepage renders. */
export function getEvents(now = new Date()): NewsletterEvent[] {
  return getCurrentWeek(now)?.events ?? [];
}

export function getWeek(slug: string): NewsletterWeek | undefined {
  return getWeeks().find((week) => week.slug === slug);
}

export function weekDescription(week: NewsletterWeek): string {
  if (week.meta.preview) return week.meta.preview;
  return `${week.meta.subject} Family events in Norfolk for children aged 0–10, ${formatWeekRange(week.meta.week_start, week.meta.week_end)}.`;
}

function datesInWeek(event: NewsletterEvent, week: NewsletterWeek): string[] {
  return event.dates.filter((date) => date >= week.meta.week_start && date <= week.meta.week_end);
}

/**
 * Day sections for the homepage. Events on four or more days in the
 * week are returned once, under allWeek, so a daily opening is not repeated.
 */
export function groupEventsByDay(week: NewsletterWeek): { allWeek: NewsletterEvent[]; days: DayGroup[] } {
  const allWeek: NewsletterEvent[] = [];
  const byDay = new Map<string, NewsletterEvent[]>();

  for (const event of week.events) {
    const dates = datesInWeek(event, week);
    if (dates.length === 0 || dates.length >= 4) {
      allWeek.push(event);
      continue;
    }
    for (const date of dates) {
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
