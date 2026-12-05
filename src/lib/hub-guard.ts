import { HUB_SLUGS } from '../data/areas.ts';

/** Build fails when a current event's town is not in the area lookup. */
export function assertMappedHubs(
  events: readonly { name: string; place?: string; area?: string; hub: string }[],
  where: string,
): void {
  const missing = events.filter((event) => !(HUB_SLUGS as readonly string[]).includes(event.hub));
  if (missing.length === 0) return;
  const list = missing.map((event) => `${event.name} (${event.place || event.area || 'no place'})`).join(', ');
  throw new Error(`${where} not mapped to a hub: ${list}. Add the town to src/data/areas.ts.`);
}
