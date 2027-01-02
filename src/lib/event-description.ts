/**
 * Event meta descriptions are generated from the listing: a date, a place
 * and a price, at most 155 characters. Nothing here is invented. A blurb is
 * kept only when the facts still fit. When the full facts are too long, the
 * description keeps complete phrases rather than cutting mid-sentence.
 */
export const MAX_META_DESCRIPTION = 155;

export interface EventDescriptionSource {
  dates?: readonly string[];
  when_label?: string;
  place?: string;
  area?: string;
  price?: string;
  blurb?: string;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const SHORT_DATE = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
const DANGLING = new Set([
  'a',
  'an',
  'and',
  'or',
  'the',
  'of',
  'for',
  'to',
  'with',
  'from',
  'in',
  'on',
  'at',
  'by',
  'plus',
  'incl',
  'including',
  'under',
  'over',
  'new',
]);

export function eventDateLabel(event: Pick<EventDescriptionSource, 'dates' | 'when_label'>): string {
  const dates = [...(event.dates ?? [])].filter(isRealIsoDate).sort();
  if (dates.length === 0) return squash(event.when_label ?? '');
  if (dates.length === 1) return formatIso(dates[0] ?? '');
  if (dates.length === 2) return `${formatIso(dates[0] ?? '')} & ${formatIso(dates[1] ?? '')}`;
  return `${formatIso(dates[0] ?? '')} – ${formatIso(dates[dates.length - 1] ?? '')}`;
}

export function eventMetaDescription(
  event: EventDescriptionSource,
  options: { ended?: boolean; max?: number } = {},
): string {
  const max = options.max ?? MAX_META_DESCRIPTION;
  const date = eventDateLabel(event);
  const place = squash(event.place || event.area || '');
  const price = squash(event.price || '');
  const blurb = squash(event.blurb || '');
  const prefix = options.ended ? 'This event has ended.' : '';
  const facts = [date, place, price].filter(Boolean).join('. ');

  const withBlurb = compose([prefix, blurb, facts]);
  if (withBlurb.length <= max && contains(withBlurb, [date, place, price])) return withBlurb;

  const plain = compose([prefix, facts]);
  if (plain.length <= max && contains(plain, [date, place, price])) return plain;

  return fit(prefix, date, place, price, max);
}

function fit(prefix: string, date: string, place: string, price: string, max: number): string {
  const dates = completeForms(date);
  const places = completeForms(place);
  const prices = completeForms(price);
  for (const dateText of dates) {
    for (const placeText of places) {
      for (const priceText of prices) {
        const text = compose([prefix, [dateText, placeText, priceText].filter(Boolean).join('. ')]);
        if (text.length <= max) return text;
      }
    }
  }
  for (const dateText of dates) {
    for (const placeText of places) {
      const text = compose([prefix, [dateText, placeText].filter(Boolean).join('. ')]);
      if (text.length <= max) return text;
    }
  }
  const fallback = compose([prefix, dates[0] || date]);
  return fallback.length <= max ? fallback : compose([prefix, clipWords(dates[0] || date, Math.max(12, max - prefix.length - 2))]);
}

function completeForms(text: string): string[] {
  const value = squash(text);
  if (!value) return [''];
  const found = new Set<string>();
  if (isCompletePhrase(value)) found.add(value);
  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];
    const sentenceBreak = char === '.' && (index === value.length - 1 || value[index + 1] === ' ');
    if (sentenceBreak || char === ';' || char === ',') {
      const prefix = value.slice(0, index).trim();
      if (isCompletePhrase(prefix)) found.add(prefix);
    }
  }
  const forms = [...found].sort((left, right) => right.length - left.length);
  return forms.length > 0 ? forms : [clipWords(value, value.length)];
}

function isCompletePhrase(text: string): boolean {
  const value = squash(text);
  if (!value) return false;
  const opens = value.match(/\(/g)?.length ?? 0;
  const closes = value.match(/\)/g)?.length ?? 0;
  if (opens !== closes) return false;
  if (/[/,;:–—-]$/.test(value)) return false;
  const last = value.split(/\s+/).pop()?.toLowerCase().replace(/[^a-z0-9+]/g, '') ?? '';
  return !DANGLING.has(last);
}

function compose(parts: string[]): string {
  let out = '';
  for (const part of parts) {
    const bit = squash(part);
    if (!bit) continue;
    if (!out) {
      out = bit;
      continue;
    }
    if (!/[.!?]$/.test(out)) out += '.';
    out += ` ${bit}`;
  }
  if (out && !/[.!?]$/.test(out)) out += '.';
  return out;
}

function contains(text: string, facts: string[]): boolean {
  return facts.every((fact) => !fact || text.includes(fact));
}

function clipWords(text: string, max: number): string {
  const value = squash(text);
  if (value.length <= max) return value;
  const cut = value.lastIndexOf(' ', max);
  const sliced = (cut >= 8 ? value.slice(0, cut) : value.slice(0, max)).trim().replace(/[\s,;:–—-]+$/g, '');
  return sliced.length > 0 ? sliced : value.slice(0, max).trim();
}

function squash(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function formatIso(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number);
  return SHORT_DATE.format(new Date(Date.UTC(year, (month ?? 1) - 1, day ?? 1)));
}

function isRealIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, (month ?? 1) - 1, day ?? 1));
  return date.getUTCFullYear() === year && date.getUTCMonth() === (month ?? 1) - 1 && date.getUTCDate() === day;
}
