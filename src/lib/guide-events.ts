import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  eventIsCurrent,
  eventsLinkedInText,
  withEventNodes,
  type EventJsonLdOptions,
  type EventJsonLdSource,
} from './event-jsonld.ts';
import { londonISODate } from './weeks.ts';

/** Add Event nodes for upcoming events whose official URL is linked from this page. */
export function guideJsonLd<T extends Record<string, unknown>>(
  relativePage: string,
  jsonLd: T,
  events: readonly EventJsonLdSource[],
  options: EventJsonLdOptions,
  today = londonISODate(),
): T | { '@context': 'https://schema.org'; '@graph': unknown[] } {
  const source = readFileSync(path.join(process.cwd(), relativePage), 'utf8');
  const linked = eventsLinkedInText(source, events).filter((event) => eventIsCurrent(event, today));
  return withEventNodes(jsonLd, linked, { ...options, today });
}
