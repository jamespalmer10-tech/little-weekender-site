import {
  distanceMiles,
  hubLabel,
  matchTown,
  nearestTown,
  type HubSlug,
  type PlaceMatch,
} from '../data/areas.ts';
import { hubPageHref } from '../data/hub-pages.ts';

export interface DayOut {
  kind: 'event' | 'guide';
  id: string;
  name: string;
  href: string;
  place: string;
  town: string;
  hub: string;
  lat: number;
  lng: number;
  search: string;
}

export type SearchSource = 'homepage' | 'events' | 'areas';

export interface LocationSearchEvent {
  query: string;
  source: SearchSource;
  matched_hub: HubSlug | 'none';
  matched_town: string;
  result_count: number;
  zero_results: boolean;
  near_me: boolean;
}

export interface NearMeEvent {
  status: 'granted' | 'denied' | 'unavailable' | 'timeout';
  matched_hub: HubSlug | 'none';
  result_count?: number;
}

export interface SearchOutcome {
  items: Array<DayOut & { miles: number | null }>;
  nearby: boolean;
  message: string;
  heading: string;
  place: PlaceMatch | null;
  event: LocationSearchEvent;
  /** Set when the nearby sentence can link to a live hub page. Not sent to analytics. */
  hubHref: string | null;
  hubName: string;
}

const QUERY_MAX = 60;

export function trackingQuery(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, QUERY_MAX);
}

export function formatMiles(miles: number): string {
  if (!Number.isFinite(miles) || miles < 0.5) return 'under a mile';
  const rounded = Math.max(1, Math.round(miles));
  return rounded === 1 ? 'about 1 mile' : `about ${rounded} miles`;
}

export function nearbyMessage(town: string, hubName: string): string {
  return `Nothing in ${town} this week — here's what's on nearby in ${hubName}`;
}

export function nearbyFallback(town: string, hub: string): { message: string; href: string | null; hubName: string } {
  const name = hubLabel(hub);
  return {
    message: nearbyMessage(town, name),
    href: hubPageHref(hub, town),
    hubName: name,
  };
}

export function sortByDistance<T extends { lat: number; lng: number; name?: string }>(
  items: readonly T[],
  origin: { lat: number; lng: number },
): Array<T & { miles: number }> {
  return items
    .map((item) => ({ ...item, miles: distanceMiles(origin, item) }))
    .sort((a, b) => a.miles - b.miles || (a.name ?? '').localeCompare(b.name ?? '', 'en-GB'));
}

function safePayload(data: object): boolean {
  const json = JSON.stringify(data);
  if (/"lat"|"lng"|latitude|longitude|coordinate/i.test(json)) return false;
  if (/-?\d{1,3}\.\d{3,}/.test(json)) return false;
  return true;
}

export function locationSearchData(event: LocationSearchEvent): LocationSearchEvent | null {
  const data: LocationSearchEvent = {
    query: event.query,
    source: event.source,
    matched_hub: event.matched_hub,
    matched_town: event.matched_town,
    result_count: event.result_count,
    zero_results: event.zero_results,
    near_me: event.near_me,
  };
  return safePayload(data) ? data : null;
}

export function locationNearMeData(input: {
  status: NearMeEvent['status'];
  origin?: { lat: number; lng: number } | null;
  resultCount?: number;
}): NearMeEvent | null {
  const matched_hub = input.origin ? nearestTown(input.origin).hub : 'none';
  const data: NearMeEvent = { status: input.status, matched_hub };
  if (typeof input.resultCount === 'number') data.result_count = input.resultCount;
  return safePayload(data) ? data : null;
}

export function searchDaysOut(options: {
  rawQuery: string;
  source: SearchSource;
  items: readonly DayOut[];
  nearMe?: boolean;
  origin?: { lat: number; lng: number } | null;
  resolvedLabel?: string;
}): SearchOutcome {
  const nearMe = options.nearMe === true;
  const typed = options.resolvedLabel ?? options.rawQuery;
  const place = nearMe ? null : matchTown(typed);
  let origin = options.origin ?? null;
  let matchedHub: HubSlug | 'none' = 'none';
  let matchedTown = 'none';
  let label = '';

  if (nearMe && origin) {
    const near = nearestTown(origin);
    matchedHub = near.hub;
    matchedTown = near.town;
    label = near.label;
  } else if (place) {
    matchedHub = place.hub;
    matchedTown = place.town;
    label = place.label;
    origin = { lat: place.lat, lng: place.lng };
  }

  let chosen: readonly DayOut[] = [];
  let nearby = false;
  let message = '';
  let heading = '';
  let hubHref: string | null = null;
  let hubName = '';

  if (nearMe && origin) {
    chosen = options.items;
    heading = `Days out near ${label}`;
  } else if (place && origin) {
    const direct = options.items.filter((item) => item.town === place.town);
    if (direct.length > 0) {
      chosen = direct;
      heading = `Days out in ${label}`;
    } else {
      const inHub = options.items.filter((item) => item.hub === place.hub);
      chosen = inHub.length > 0 ? inHub : options.items;
      nearby = chosen.length > 0;
      const fallback = nearbyFallback(place.town, place.hub);
      message = fallback.message;
      hubHref = nearby ? fallback.href : null;
      hubName = nearby ? fallback.hubName : '';
      heading = 'Days out nearby';
    }
  } else {
    const query = trackingQuery(options.rawQuery);
    if (query) {
      chosen = options.items.filter((item) => item.search.includes(query));
      heading = chosen.length > 0 ? `Days out matching “${query}”` : 'No matches';
      if (chosen.length === 0) {
        message = `Nothing matches “${query}”. Try a town, village or postcode such as Holt or NR3.`;
      }
    }
  }

  const items = origin ? sortByDistance(chosen, origin) : chosen.map((item) => ({ ...item, miles: null }));
  const queryLabel = nearMe ? label || 'near me' : typed;
  const event: LocationSearchEvent = {
    query: trackingQuery(queryLabel),
    source: options.source,
    matched_hub: matchedHub,
    matched_town: matchedTown,
    result_count: items.length,
    zero_results: items.length === 0,
    near_me: nearMe,
  };

  return { items, nearby, message, heading, place, event, hubHref, hubName };
}

export function eventsSearchEvent(rawQuery: string, resultCount: number): LocationSearchEvent | null {
  const place = matchTown(rawQuery);
  return locationSearchData({
    query: trackingQuery(rawQuery),
    source: 'events',
    matched_hub: place?.hub ?? 'none',
    matched_town: place?.town ?? 'none',
    result_count: resultCount,
    zero_results: resultCount === 0,
    near_me: false,
  });
}
