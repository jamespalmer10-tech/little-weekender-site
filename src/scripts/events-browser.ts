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
  const wd = weekday(today);
  const monday = addDays(today, wd === 0 ? -6 : 1 - wd);
  return [monday, addDays(monday, 6)];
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
  if (when === 'date') return Boolean(picked) && dates.includes(picked);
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
  if (params.area && card.dataset.area !== params.area) return false;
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

function applyForm(form: HTMLFormElement, params: URLSearchParams) {
  const q = form.querySelector<HTMLInputElement>('[name="q"]');
  if (q) q.value = params.get('q') ?? '';
  const when = params.get('when') ?? '';
  form.querySelectorAll<HTMLInputElement>('[name="when"]').forEach((input) => {
    input.checked = input.value === when;
  });
  const date = form.querySelector<HTMLInputElement>('[name="date"]');
  if (date) date.value = params.get('date') ?? '';
  const area = form.querySelector<HTMLSelectElement>('[name="area"]');
  if (area) area.value = params.get('area') ?? '';
  const age = form.querySelector<HTMLSelectElement>('[name="age"]');
  if (age) age.value = params.get('age') ?? '';
  const price = form.querySelector<HTMLSelectElement>('[name="price"]');
  if (price) price.value = params.get('price') ?? '';
  const sort = form.querySelector<HTMLSelectElement>('[name="sort"]');
  if (sort) sort.value = params.get('sort') ?? 'date';
  const tags = new Set(params.getAll('tag'));
  form.querySelectorAll<HTMLInputElement>('[name="tag"]').forEach((input) => {
    input.checked = tags.has(input.value);
  });
}

function sortCards(cards: HTMLElement[], sort: string) {
  const parent = cards[0]?.parentElement;
  if (!parent) return;
  const ranked = [...cards].sort((a, b) => {
    if (sort === 'name') return (a.dataset.sortName ?? '').localeCompare(b.dataset.sortName ?? '');
    if (sort === 'price') return Number(a.dataset.sortPrice ?? 2) - Number(b.dataset.sortPrice ?? 2) || (a.dataset.sortName ?? '').localeCompare(b.dataset.sortName ?? '');
    return (a.dataset.sortDate ?? '').localeCompare(b.dataset.sortDate ?? '') || (a.dataset.sortName ?? '').localeCompare(b.dataset.sortName ?? '');
  });
  for (const card of ranked) parent.append(card);
}

export function bindEventsBrowser() {
  const root = document.querySelector<HTMLElement>('[data-events]');
  const form = document.querySelector<HTMLFormElement>('#event-filters');
  if (!root || !form) return;

  const count = document.querySelector<HTMLElement>('#result-count');
  const empty = document.querySelector<HTMLElement>('#no-results');
  const sheet = document.querySelector<HTMLElement>('#filters');
  const openButton = document.querySelector<HTMLButtonElement>('#filters-open');
  const closeButton = document.querySelector<HTMLButtonElement>('#filters-close');
  const backdrop = document.querySelector<HTMLElement>('#filters-backdrop');
  const dateField = form.querySelector<HTMLElement>('[data-date-field]');
  const cards = [...root.querySelectorAll<HTMLElement>('[data-id]')];
  const today = londonToday();
  const mobile = window.matchMedia('(max-width: 799px)');

  const render = (params: URLSearchParams, updateUrl: boolean) => {
    const filters = readParams(params);
    let shown = 0;
    for (const card of cards) {
      const match = cardMatches(card, filters, today);
      card.hidden = !match;
      if (match) shown += 1;
    }
    sortCards(cards.filter((card) => !card.hidden), filters.sort);
    if (count) {
      const noun = shown === 1 ? 'event' : 'events';
      count.textContent = `${shown} ${noun}`;
    }
    if (empty) empty.hidden = shown !== 0;
    if (dateField) dateField.hidden = filters.when !== 'date';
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
    sheet.inert = mobile.matches && !sheet.classList.contains('is-open');
  };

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
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeSheet();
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

  const weekend = document.querySelector<HTMLAnchorElement>('a[href="/events?when=weekend"]');
  if (weekend && new URLSearchParams(window.location.search).get('when') === 'weekend' && window.location.pathname.replace(/\/$/, '') === '/events') {
    weekend.setAttribute('aria-current', 'page');
  }
}
