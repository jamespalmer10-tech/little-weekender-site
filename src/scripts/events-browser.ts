import { distanceMiles, matchTown } from '../data/areas.ts';
import { eventsSearchEvent, formatMiles, nearbyFallback } from '../lib/location-search.ts';
import { featuredFirst } from '../lib/listing-order.ts';
import { eventsThisWeek } from '../lib/week-range.ts';
import { fillNearbyNote } from './nearby-note';
import { trackUmami } from './umami';

const AGE_BANDS: Record<string, [number, number]> = {
  babies: [0, 1],
  toddlers: [1, 3],
  preschool: [3, 5],
  fives: [5, 10],
  under5: [0, 4],
};

function londonToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function addDays(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function weekday(iso: string): number {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1)).getUTCDay();
}

function thisWeek(today: string): [string, string] {
  const { start, end } = eventsThisWeek(today);
  return [start, end];
}

function thisWeekend(today: string): [string, string] {
  const wd = weekday(today);
  const saturday = wd === 6 ? today : wd === 0 ? addDays(today, -1) : addDays(today, 6 - wd);
  return [saturday, addDays(saturday, 1)];
}

function overlapsAge(minRaw: string, maxRaw: string, band: [number, number]): boolean {
  if (minRaw === '' && maxRaw === '') return false;
  const min = minRaw === '' ? 0 : Number(minRaw);
  const max = maxRaw === '' ? 99 : Number(maxRaw);
  return min <= band[1] && max >= band[0];
}

function matchesWhen(dates: string[], when: string, picked: string, today: string): boolean {
  if (!when) return true;
  if (dates.length === 0) return false;
  if (when === 'today') return dates.includes(today);
  if (when === 'weekend') {
    const [start, end] = thisWeekend(today);
    return dates.some((date) => date >= start && date <= end);
  }
  if (when === 'week') {
    const [start, end] = thisWeek(today);
    return dates.some((date) => date >= start && date <= end);
  }
  if (when === 'date') return !picked || dates.includes(picked);
  return true;
}

function readParams(params: URLSearchParams) {
  return {
    q: (params.get('q') ?? '').trim().toLowerCase(),
    when: params.get('when') ?? '',
    date: params.get('date') ?? '',
    area: params.get('area') ?? '',
    age: params.get('age') ?? '',
    price: params.get('price') ?? '',
    tags: params.getAll('tag').filter(Boolean),
    sort: params.get('sort') ?? 'date',
  };
}

function cardMatches(card: HTMLElement, params: ReturnType<typeof readParams>, today: string): boolean {
  if (params.q && !(card.dataset.search ?? '').includes(params.q)) return false;
  if (params.area && card.dataset.hub !== params.area && card.dataset.area !== params.area) return false;
  const dates = (card.dataset.dates ?? '').split(',').filter(Boolean);
  if (!matchesWhen(dates, params.when, params.date, today)) return false;
  const tier = card.dataset.price ?? 'paid';
  if (params.price === 'free' && tier !== 'free') return false;
  if (params.price === 'paid' && tier === 'free') return false;
  if (params.price === 'under5' && tier !== 'free' && tier !== 'under5') return false;
  const band = params.age ? AGE_BANDS[params.age] : undefined;
  if (band && !overlapsAge(card.dataset.ageMin ?? '', card.dataset.ageMax ?? '', band)) return false;
  if (params.tags.length > 0) {
    const tags = new Set((card.dataset.tags ?? '').split(' ').filter(Boolean));
    if (!params.tags.some((tag) => tags.has(tag))) return false;
  }
  return true;
}

function writeParams(form: HTMLFormElement): URLSearchParams {
  const data = new FormData(form);
  const params = new URLSearchParams();
  const q = String(data.get('q') ?? '').trim();
  const when = String(data.get('when') ?? '');
  const date = String(data.get('date') ?? '');
  const area = String(data.get('area') ?? '');
  const age = String(data.get('age') ?? '');
  const price = String(data.get('price') ?? '');
  const sort = String(data.get('sort') ?? 'date');
  if (q) params.set('q', q);
  if (when) params.set('when', when);
  if (when === 'date' && date) params.set('date', date);
  if (area) params.set('area', area);
  if (age) params.set('age', age);
  if (price) params.set('price', price);
  for (const tag of data.getAll('tag')) {
    if (tag) params.append('tag', String(tag));
  }
  if (sort && sort !== 'date') params.set('sort', sort);
  return params;
}

function setChoice(form: HTMLFormElement, name: string, value: string) {
  const fields = [...form.querySelectorAll<HTMLInputElement | HTMLSelectElement>(`[name="${name}"]`)];
  const select = fields.find((field): field is HTMLSelectElement => field instanceof HTMLSelectElement);
  if (select) {
    select.value = value;
    return;
  }
  fields.forEach((field) => {
    if (field instanceof HTMLInputElement) field.checked = field.value === value;
  });
}

function applyForm(form: HTMLFormElement, params: URLSearchParams) {
  const q = form.querySelector<HTMLInputElement>('[name="q"]');
  if (q) q.value = params.get('q') ?? '';
  setChoice(form, 'when', params.get('when') ?? '');
  const date = form.querySelector<HTMLInputElement>('[name="date"]');
  if (date) date.value = params.get('date') ?? '';
  setChoice(form, 'area', params.get('area') ?? '');
  setChoice(form, 'age', params.get('age') ?? '');
  setChoice(form, 'price', params.get('price') ?? '');
  const sort = form.querySelector<HTMLSelectElement>('[name="sort"]');
  if (sort) sort.value = params.get('sort') ?? 'date';
  const tags = new Set(params.getAll('tag'));
  form.querySelectorAll<HTMLInputElement>('[name="tag"]').forEach((input) => {
    input.checked = tags.has(input.value);
  });
}

function choiceLabel(form: HTMLFormElement, name: string, value: string): string {
  const field = [...form.querySelectorAll<HTMLInputElement>(`[name="${name}"]`)].find((input) => input.value === value);
  return field?.closest('label')?.textContent?.replace(/\s+/g, ' ').trim() || value;
}

function sortCards(cards: HTMLElement[], sort: string) {
  const parent = cards[0]?.parentElement;
  if (!parent) return;
  const ranked = [...cards].sort((a, b) => {
    if (sort === 'name') return (a.dataset.sortName ?? '').localeCompare(b.dataset.sortName ?? '');
    if (sort === 'price') return Number(a.dataset.sortPrice ?? 2) - Number(b.dataset.sortPrice ?? 2) || (a.dataset.sortName ?? '').localeCompare(b.dataset.sortName ?? '');
    const featured = featuredFirst(
      { featured: a.dataset.featured === 'true' },
      { featured: b.dataset.featured === 'true' },
    );
    return featured || (a.dataset.sortDate ?? '').localeCompare(b.dataset.sortDate ?? '') || (a.dataset.sortName ?? '').localeCompare(b.dataset.sortName ?? '');
  });
  for (const card of ranked) parent.append(card);
}

export interface EventPoint {
  lat: number;
  lng: number;
  hub: string;
  town: string;
}

export function bindEventsBrowser(points: Record<string, EventPoint> = {}) {
  const root = document.querySelector<HTMLElement>('[data-events]');
  const form = document.querySelector<HTMLFormElement>('#event-filters');
  if (!root || !form) return;

  const count = document.querySelector<HTMLElement>('#result-count');
  const applyButton = document.querySelector<HTMLButtonElement>('#filters-apply');
  const badge = document.querySelector<HTMLElement>('#filter-badge');
  const active = document.querySelector<HTMLElement>('#active-filters');
  const empty = document.querySelector<HTMLElement>('#no-results');
  const nearbyNote = document.querySelector<HTMLElement>('#events-nearby');
  const sheet = document.querySelector<HTMLElement>('#filters');
  const openButton = document.querySelector<HTMLButtonElement>('#filters-open');
  const closeButton = document.querySelector<HTMLButtonElement>('#filters-close');
  const clearButton = document.querySelector<HTMLButtonElement>('#filters-clear');
  const backdrop = document.querySelector<HTMLElement>('#filters-backdrop');
  const dateField = form.querySelector<HTMLElement>('[data-date-field]');
  const cards = [...root.querySelectorAll<HTMLElement>('[data-id]')];
  const today = londonToday();
  const mobile = window.matchMedia('(max-width: 799px)');

  const chipButtons = (filters: ReturnType<typeof readParams>) => {
    const chips: { key: string; value: string; label: string }[] = [];
    if (filters.q) chips.push({ key: 'q', value: filters.q, label: `“${filters.q}”` });
    if (filters.when === 'date' && filters.date) {
      chips.push({ key: 'when', value: 'date', label: choiceLabel(form, 'when', 'date') + `: ${filters.date}` });
    } else if (filters.when) {
      chips.push({ key: 'when', value: filters.when, label: choiceLabel(form, 'when', filters.when) });
    }
    if (filters.area) chips.push({ key: 'area', value: filters.area, label: choiceLabel(form, 'area', filters.area) });
    if (filters.age) chips.push({ key: 'age', value: filters.age, label: choiceLabel(form, 'age', filters.age) });
    if (filters.price) chips.push({ key: 'price', value: filters.price, label: choiceLabel(form, 'price', filters.price) });
    for (const tag of filters.tags) chips.push({ key: 'tag', value: tag, label: choiceLabel(form, 'tag', tag) });
    return chips;
  };

  let trackTimer = 0;
  let lastTracked = '';
  const scheduleTrack = (filters: ReturnType<typeof readParams>, shown: number) => {
    const active = Boolean(
      filters.q || filters.when || filters.date || filters.area || filters.age || filters.price || filters.tags.length > 0,
    );
    if (!active) return;
    const payload = eventsSearchEvent(filters.q, shown);
    const signature = JSON.stringify(payload);
    if (!payload || signature === lastTracked) return;
    window.clearTimeout(trackTimer);
    trackTimer = window.setTimeout(() => {
      lastTracked = signature;
      trackUmami('location_search', payload);
    }, 400);
  };

  const render = (params: URLSearchParams, updateUrl: boolean) => {
    const filters = readParams(params);
    let shown = 0;
    for (const card of cards) {
      const match = cardMatches(card, filters, today);
      card.hidden = !match;
      if (match) shown += 1;
    }
    const place = filters.q ? matchTown(filters.q) : null;
    const directShown = shown;
    if (place && shown === 0) {
      const relaxed = { ...filters, q: '' };
      shown = 0;
      for (const card of cards) {
        const point = points[card.dataset.id ?? ''];
        const match = point?.hub === place.hub && cardMatches(card, relaxed, today);
        card.hidden = !match;
        if (match) shown += 1;
      }
    }
    const nearby = Boolean(place && directShown === 0);
    if (place) {
      const origin = { lat: place.lat, lng: place.lng };
      const visible = cards.filter((card) => !card.hidden);
      visible.sort((a, b) => {
        const aPoint = points[a.dataset.id ?? ''];
        const bPoint = points[b.dataset.id ?? ''];
        const aMiles = aPoint ? distanceMiles(origin, aPoint) : Number.POSITIVE_INFINITY;
        const bMiles = bPoint ? distanceMiles(origin, bPoint) : Number.POSITIVE_INFINITY;
        return aMiles - bMiles || (a.dataset.sortName ?? '').localeCompare(b.dataset.sortName ?? '', 'en-GB');
      });
      const parent = cards[0]?.parentElement;
      if (parent) {
        for (const card of visible) parent.append(card);
      }
      for (const card of cards) {
        const existing = card.querySelector<HTMLElement>('.d-card__miles');
        const point = points[card.dataset.id ?? ''];
        if (card.hidden || !point) {
          existing?.remove();
          continue;
        }
        const note = existing ?? document.createElement('p');
        note.className = 'd-card__miles';
        note.textContent = formatMiles(distanceMiles(origin, point));
        if (!existing) card.append(note);
      }
    } else {
      sortCards(cards.filter((card) => !card.hidden), filters.sort);
      for (const card of cards) card.querySelector('.d-card__miles')?.remove();
    }
    const noun = shown === 1 ? 'event' : 'events';
    if (count) count.textContent = `${shown} ${noun}`;
    if (applyButton) applyButton.textContent = `Show ${shown} ${noun}`;
    if (empty) empty.hidden = shown !== 0;
    if (nearbyNote) {
      if (nearby && place) {
        const fallback = nearbyFallback(place.town, place.hub);
        nearbyNote.hidden = false;
        fillNearbyNote(nearbyNote, fallback.message, fallback.href, fallback.hubName);
      } else {
        nearbyNote.hidden = true;
        fillNearbyNote(nearbyNote, '', null, '');
      }
    }
    scheduleTrack(filters, shown);
    if (dateField) dateField.hidden = filters.when !== 'date';
    const chips = chipButtons(filters);
    const filterCount = chips.filter((chip) => chip.key !== 'q').length;
    if (badge) {
      badge.hidden = filterCount === 0;
      badge.textContent = String(filterCount);
    }
    if (active) {
      active.replaceChildren();
      active.hidden = chips.length === 0;
      for (const chip of chips) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'active-chip';
        button.dataset.clear = chip.key;
        button.dataset.value = chip.value;
        button.append(document.createTextNode(`${chip.label} `));
        const mark = document.createElement('span');
        mark.setAttribute('aria-hidden', 'true');
        mark.textContent = '×';
        const spoken = document.createElement('span');
        spoken.className = 'visually-hidden';
        spoken.textContent = ' Remove filter';
        button.append(mark, spoken);
        active.append(button);
      }
    }
    if (updateUrl) {
      const next = `${window.location.pathname}${params.toString() ? `?${params}` : ''}`;
      window.history.replaceState(null, '', next);
    }
    document.documentElement.classList.remove('events-wait');
  };

  const sync = (updateUrl: boolean) => render(writeParams(form), updateUrl);

  applyForm(form, new URLSearchParams(window.location.search));
  render(new URLSearchParams(window.location.search), false);

  form.addEventListener('input', () => sync(true));
  form.addEventListener('change', () => sync(true));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    sync(true);
    closeSheet();
  });

  const setInert = () => {
    if (!sheet) return;
    const open = sheet.classList.contains('is-open');
    sheet.inert = mobile.matches && !open;
    openButton?.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open && mobile.matches) {
      sheet.setAttribute('role', 'dialog');
      sheet.setAttribute('aria-modal', 'true');
    } else {
      sheet.removeAttribute('role');
      sheet.removeAttribute('aria-modal');
    }
  };

  const focusable = () =>
    [...(sheet?.querySelectorAll<HTMLElement>('button, a, input, select, textarea') ?? [])].filter(
      (element) => !element.disabled && element.tabIndex !== -1 && element.getClientRects().length > 0,
    );

  const closeSheet = () => {
    if (!sheet || !mobile.matches) return;
    sheet.classList.remove('is-open');
    backdrop?.classList.remove('is-open');
    document.body.classList.remove('sheet-open');
    setInert();
    openButton?.focus();
  };

  const openSheet = () => {
    if (!sheet || !mobile.matches) return;
    sheet.classList.add('is-open');
    backdrop?.classList.add('is-open');
    document.body.classList.add('sheet-open');
    setInert();
    closeButton?.focus();
  };

  openButton?.addEventListener('click', openSheet);
  closeButton?.addEventListener('click', closeSheet);
  backdrop?.addEventListener('click', closeSheet);
  clearButton?.addEventListener('click', () => {
    const search = form.querySelector<HTMLInputElement>('[name="q"]');
    if (search) search.value = '';
    setChoice(form, 'when', '');
    setChoice(form, 'area', '');
    setChoice(form, 'age', '');
    setChoice(form, 'price', '');
    const date = form.querySelector<HTMLInputElement>('[name="date"]');
    if (date) date.value = '';
    form.querySelectorAll<HTMLInputElement>('[name="tag"]').forEach((input) => {
      input.checked = false;
    });
    sync(true);
  });
  active?.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement | null)?.closest('button');
    if (!button) return;
    const key = button.dataset.clear;
    const value = button.dataset.value ?? '';
    if (key === 'q') {
      const search = form.querySelector<HTMLInputElement>('[name="q"]');
      if (search) search.value = '';
    } else if (key === 'tag') {
      const box = [...form.querySelectorAll<HTMLInputElement>('[name="tag"]')].find((input) => input.value === value);
      if (box) box.checked = false;
    } else if (key === 'when') {
      setChoice(form, 'when', '');
      const date = form.querySelector<HTMLInputElement>('[name="date"]');
      if (date) date.value = '';
    } else if (key) {
      setChoice(form, key, '');
    }
    sync(true);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeSheet();
    if (event.key !== 'Tab' || !sheet?.classList.contains('is-open')) return;
    const items = focusable();
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
  mobile.addEventListener('change', () => {
    if (!mobile.matches) {
      sheet?.classList.remove('is-open');
      backdrop?.classList.remove('is-open');
      document.body.classList.remove('sheet-open');
    }
    setInert();
  });
  setInert();

  if (new URLSearchParams(window.location.search).get('when') === 'weekend' && window.location.pathname.replace(/\/$/, '') === '/events') {
    document.querySelectorAll<HTMLAnchorElement>('a[href="/events?when=weekend"]').forEach((link) => {
      link.setAttribute('aria-current', 'page');
    });
  }
}
