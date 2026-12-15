/**
 * Hubs that have a real page. Towns with an on-page section get a hash.
 * Search fallbacks read this map. Hubs that are not listed keep plain text.
 */

import type { HubSlug } from './areas.ts';

export const HOLT_ANCHOR = 'holt';
export const NORWICH_ANCHOR = 'norwich';
export const WROXHAM_ANCHOR = 'wroxham';
export const KINGS_LYNN_ANCHOR = 'kings-lynn';
export const GORLESTON_ANCHOR = 'great-yarmouth';
export const THETFORD_ANCHOR = 'thetford-forest';
export const WYMONDHAM_ANCHOR = 'wymondham';

export interface HubPageRef {
  href: string;
  townAnchors: Readonly<Record<string, string>>;
}

export const HUB_PAGES: Partial<Record<HubSlug, HubPageRef>> = {
  norwich: {
    href: '/areas/norwich/',
    townAnchors: { Norwich: NORWICH_ANCHOR },
  },
  'north-norfolk': {
    href: '/areas/north-norfolk/',
    townAnchors: { Holt: HOLT_ANCHOR },
  },
  broads: {
    href: '/areas/broads/',
    townAnchors: { Wroxham: WROXHAM_ANCHOR, Hoveton: WROXHAM_ANCHOR },
  },
  'great-yarmouth-east-coast': {
    href: '/areas/great-yarmouth-east-coast/',
    townAnchors: { 'Great Yarmouth': GORLESTON_ANCHOR, Gorleston: GORLESTON_ANCHOR },
  },
  'west-norfolk': {
    href: '/areas/west-norfolk/',
    townAnchors: { "King's Lynn": KINGS_LYNN_ANCHOR },
  },
  breckland: {
    href: '/areas/breckland/',
    townAnchors: { Thetford: THETFORD_ANCHOR },
  },
  'south-norfolk': {
    href: '/areas/south-norfolk/',
    townAnchors: { Wymondham: WYMONDHAM_ANCHOR },
  },
};

export function hubPageHref(hub: string, town?: string): string | null {
  const page = HUB_PAGES[hub as HubSlug];
  if (!page) return null;
  const anchor = town ? page.townAnchors[town] : undefined;
  return anchor ? `${page.href}#${anchor}` : page.href;
}
