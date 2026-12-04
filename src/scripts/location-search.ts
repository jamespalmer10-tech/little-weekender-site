import { suggestPlaces, type PlaceMatch } from '../data/areas.ts';
import {
  formatMiles,
  locationNearMeData,
  locationSearchData,
  searchDaysOut,
  type DayOut,
  type LocationSearchEvent,
  type SearchOutcome,
} from '../lib/location-search.ts';
import { fillNearbyNote } from './nearby-note';
import { trackUmami } from './umami';

const GEO_OPTIONS: PositionOptions = {
  enableHighAccuracy: false,
  timeout: 8000,
  maximumAge: 300000,
};

function statusCopy(code: number | null): { status: 'denied' | 'unavailable' | 'timeout'; message: string } {
  if (code === 1) {
    return {
      status: 'denied',
      message: 'Location is turned off for this site. Type a town, village or postcode and we’ll look from there.',
    };
  }
  if (code === 3) {
    return {
      status: 'timeout',
      message: 'That took too long. Type a town, village or postcode instead.',
    };
  }
  return {
    status: 'unavailable',
    message:
      code === null
        ? 'This browser can’t share a location. Type a town, village or postcode instead.'
        : 'We couldn’t find your location. Type a town, village or postcode instead.',
  };
}

export function bindLocationSearch(items: DayOut[]): void {
  const form = document.querySelector<HTMLFormElement>('#where-form');
  const input = document.querySelector<HTMLInputElement>('#where-norfolk');
  const status = document.querySelector<HTMLElement>('#where-status');
  const results = document.querySelector<HTMLElement>('#where-results');
  const title = document.querySelector<HTMLElement>('#where-results-title');
  const note = document.querySelector<HTMLElement>('#where-results-note');
  const list = document.querySelector<HTMLElement>('#where-results-list');
  const suggestions = document.querySelector<HTMLElement>('#where-suggestions');
  const locate = document.querySelector<HTMLButtonElement>('#use-my-location');
  if (!form || !input || !status || !results || !title || !note || !list || !suggestions || !locate) return;

  let active = -1;
  let trackTimer = 0;

  const paint = (outcome: SearchOutcome) => {
    const visible = outcome.event.near_me || outcome.event.query.length > 0;
    if (!visible) {
      results.hidden = true;
      list.replaceChildren();
      note.textContent = '';
      return outcome;
    }
    results.hidden = false;
    title.textContent = outcome.heading || 'Days out';
    note.hidden = outcome.message.length === 0;
    fillNearbyNote(note, outcome.message, outcome.hubHref, outcome.hubName);
    list.replaceChildren();
    for (const item of outcome.items) {
      const row = document.createElement('li');
      const link = document.createElement('a');
      link.href = item.href;
      link.textContent = item.name;
      const meta = document.createElement('p');
      const kind = item.kind === 'guide' ? 'Guide' : 'Event';
      const bits = [item.place, item.miles == null ? '' : formatMiles(item.miles), kind].filter(Boolean);
      meta.textContent = bits.join(' · ');
      row.append(link, meta);
      list.append(row);
    }
    if (!outcome.event.near_me) status.textContent = '';
    return outcome;
  };

  const run = (rawQuery: string, extra?: { resolvedLabel?: string; nearMe?: boolean; origin?: { lat: number; lng: number } }) =>
    paint(
      searchDaysOut({
        rawQuery,
        source: 'homepage',
        items,
        resolvedLabel: extra?.resolvedLabel,
        nearMe: extra?.nearMe,
        origin: extra?.origin,
      }),
    );

  const trackSearch = (event: LocationSearchEvent) => {
    trackUmami('location_search', locationSearchData(event));
  };

  const trackSearchSoon = (event: LocationSearchEvent) => {
    window.clearTimeout(trackTimer);
    trackTimer = window.setTimeout(() => trackSearch(event), 400);
  };

  const closeSuggestions = () => {
    active = -1;
    suggestions.hidden = true;
    suggestions.replaceChildren();
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  };

  const choose = (match: PlaceMatch) => {
    input.value = match.label;
    closeSuggestions();
    const outcome = run(match.label, { resolvedLabel: match.label });
    const url = new URL(window.location.href);
    url.searchParams.set('q', match.label);
    window.history.replaceState(null, '', `${url.pathname}${url.search}`);
    trackSearchSoon(outcome.event);
  };

  const showSuggestions = () => {
    const matches = suggestPlaces(input.value);
    suggestions.replaceChildren();
    active = -1;
    input.removeAttribute('aria-activedescendant');
    matches.forEach((match, index) => {
      const option = document.createElement('li');
      option.id = `where-option-${index}`;
      option.setAttribute('role', 'option');
      option.textContent = match.label === match.town ? match.label : `${match.label} · ${match.town}`;
      option.addEventListener('mousedown', (event) => {
        event.preventDefault();
        choose(match);
      });
      suggestions.append(option);
    });
    const open = matches.length > 0;
    suggestions.hidden = !open;
    input.setAttribute('aria-expanded', open ? 'true' : 'false');
  };

  const moveSuggestion = (delta: number) => {
    const options = [...suggestions.querySelectorAll<HTMLElement>('[role="option"]')];
    if (options.length === 0) return;
    active = (active + delta + options.length) % options.length;
    options.forEach((option, index) => option.setAttribute('aria-selected', index === active ? 'true' : 'false'));
    const current = options[active];
    if (current?.id) input.setAttribute('aria-activedescendant', current.id);
  };

  input.addEventListener('input', showSuggestions);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (suggestions.hidden) showSuggestions();
      moveSuggestion(1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      moveSuggestion(-1);
    } else if (event.key === 'Escape') {
      closeSuggestions();
    } else if (event.key === 'Enter' && active >= 0) {
      const option = suggestions.querySelectorAll<HTMLElement>('[role="option"]')[active];
      const label = option?.textContent?.split(' · ')[0]?.trim();
      if (!label) return;
      event.preventDefault();
      const match = suggestPlaces(input.value).find((item) => item.label === label);
      if (match) choose(match);
    }
  });
  input.addEventListener('blur', () => {
    window.setTimeout(closeSuggestions, 150);
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    window.clearTimeout(trackTimer);
    closeSuggestions();
    const outcome = run(input.value);
    if (!outcome.event.query) {
      status.textContent = 'Type a town, village or postcode.';
      input.focus();
      return;
    }
    const url = new URL(window.location.href);
    url.searchParams.set('q', input.value.trim());
    window.history.replaceState(null, '', `${url.pathname}${url.search}`);
    trackSearch(outcome.event);
  });

  const failLocation = (code: number | null) => {
    locate.setAttribute('aria-busy', 'false');
    const failure = statusCopy(code);
    status.textContent = failure.message;
    trackUmami('location_near_me', locationNearMeData({ status: failure.status }));
    input.focus();
  };

  locate.addEventListener('click', () => {
    if (locate.getAttribute('aria-busy') === 'true') return;
    if (!navigator.geolocation) {
      failLocation(null);
      return;
    }
    locate.setAttribute('aria-busy', 'true');
    status.textContent = 'Finding days out near you…';
    navigator.geolocation.getCurrentPosition(
      (position) => {
        locate.setAttribute('aria-busy', 'false');
        const origin = { lat: position.coords.latitude, lng: position.coords.longitude };
        const outcome = run('', { nearMe: true, origin });
        status.textContent = outcome.message || outcome.heading;
        trackUmami('location_near_me', locationNearMeData({ status: 'granted', origin, resultCount: outcome.event.result_count }));
        trackSearch(outcome.event);
      },
      (error) => failLocation(error.code),
      GEO_OPTIONS,
    );
  });

  const initial = new URLSearchParams(window.location.search).get('q');
  if (initial) {
    input.value = initial;
    trackSearch(run(initial).event);
  }
}
