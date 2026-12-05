const AGE_BANDS: Record<string, [number, number]> = {
  under5: [0, 4],
  fives: [5, 10],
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

function thisWeekend(today: string): [string, string] {
  const [year, month, day] = today.split('-').map(Number);
  const weekday = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1)).getUTCDay();
  const saturday = weekday === 6 ? today : weekday === 0 ? addDays(today, -1) : addDays(today, 6 - weekday);
  return [saturday, addDays(saturday, 1)];
}

function overlapsAge(card: HTMLElement, band: [number, number]): boolean {
  const minRaw = card.dataset.ageMin ?? '';
  const maxRaw = card.dataset.ageMax ?? '';
  if (minRaw === '' && maxRaw === '') return false;
  const min = minRaw === '' ? 0 : Number(minRaw);
  const max = maxRaw === '' ? 99 : Number(maxRaw);
  return min <= band[1] && max >= band[0];
}

function matches(card: HTMLElement, filters: Set<string>, today: string): boolean {
  if (filters.has('weekend')) {
    const dates = (card.dataset.dates ?? '').split(',').filter(Boolean);
    const [start, end] = thisWeekend(today);
    if (!dates.some((date) => date >= start && date <= end)) return false;
  }
  if (filters.has('free') && card.dataset.price !== 'free') return false;
  const under5 = AGE_BANDS.under5;
  const fives = AGE_BANDS.fives;
  if (filters.has('under5') && under5 && !overlapsAge(card, under5)) return false;
  if (filters.has('fives') && fives && !overlapsAge(card, fives)) return false;
  const tags = new Set((card.dataset.tags ?? '').split(' ').filter(Boolean));
  if (filters.has('rainy') && !tags.has('rainy-day') && !tags.has('indoor')) return false;
  if (filters.has('outdoor') && !tags.has('outdoor')) return false;
  return true;
}

export function bindHubFilters(): void {
  const root = document.querySelector<HTMLElement>('[data-hub-results]');
  if (!root) return;
  const cards = [...root.querySelectorAll<HTMLElement>('[data-id]')];
  const chips = [...document.querySelectorAll<HTMLButtonElement>('[data-hub-chip]')];
  const count = document.querySelector<HTMLElement>('#hub-count');
  const empty = document.querySelector<HTMLElement>('#hub-filter-empty');
  const place = root.dataset.placeName || 'this area';
  const today = londonToday();

  const paint = () => {
    const filters = new Set(chips.filter((chip) => chip.getAttribute('aria-pressed') === 'true').map((chip) => chip.dataset.hubChip || ''));
    let shown = 0;
    for (const card of cards) {
      const ok = matches(card, filters, today);
      card.hidden = !ok;
      if (ok) shown += 1;
    }
    const noun = shown === 1 ? 'thing' : 'things';
    if (count) count.textContent = `${shown} ${noun} on in ${place}`;
    if (empty) empty.hidden = shown !== 0 || cards.length === 0;
  };

  for (const chip of chips) {
    chip.addEventListener('click', () => {
      const pressed = chip.getAttribute('aria-pressed') === 'true';
      chip.setAttribute('aria-pressed', pressed ? 'false' : 'true');
      paint();
    });
  }

  document.querySelector('#hub-filter-clear')?.addEventListener('click', () => {
    for (const chip of chips) chip.setAttribute('aria-pressed', 'false');
    paint();
  });
}
