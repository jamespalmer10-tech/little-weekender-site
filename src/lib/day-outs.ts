import { GUIDES } from '../data/guides.ts';
import type { DayOut } from './location-search.ts';
import type { NewsletterEvent } from './weeks.ts';

export function eventsToDayOuts(events: readonly NewsletterEvent[]): DayOut[] {
  const items: DayOut[] = [];
  for (const event of events) {
    if (event.lat == null || event.lng == null) continue;
    items.push({
      kind: 'event',
      id: event.id,
      name: event.name,
      href: `/events/${event.id}/`,
      place: event.place || event.area_label || event.town,
      town: event.town,
      hub: event.hub,
      lat: event.lat,
      lng: event.lng,
      search: [event.name, event.place, event.area, event.area_label, event.town].join(' ').toLowerCase(),
    });
  }
  return items;
}

export function guidesToDayOuts(): DayOut[] {
  return GUIDES.map((guide) => ({
    kind: 'guide' as const,
    id: guide.id,
    name: guide.name,
    href: guide.href,
    place: guide.place,
    town: guide.town,
    hub: guide.hub,
    lat: guide.lat,
    lng: guide.lng,
    search: [guide.name, guide.place, guide.town].join(' ').toLowerCase(),
  }));
}

export function eventPoints(events: readonly NewsletterEvent[]): Record<string, { lat: number; lng: number; hub: string; town: string }> {
  const points: Record<string, { lat: number; lng: number; hub: string; town: string }> = {};
  for (const event of events) {
    if (event.lat == null || event.lng == null) continue;
    points[event.id] = { lat: event.lat, lng: event.lng, hub: event.hub, town: event.town };
  }
  return points;
}
