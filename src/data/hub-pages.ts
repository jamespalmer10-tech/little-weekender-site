/**
 * Hubs that have a real page. Towns with an on-page section get a hash.
 * Search fallbacks read this map. Hubs that are not listed keep plain text.
 */

import type { HubSlug } from './areas.ts';

export const HOLT_ANCHOR = 'holt';
export const NORWICH_ANCHOR = 'norwich';
export const WROXHAM_ANCHOR = 'wroxham';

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
};

export function hubPageHref(hub: string, town?: string): string | null {
  const page = HUB_PAGES[hub as HubSlug];
  if (!page) return null;
  const anchor = town ? page.townAnchors[town] : undefined;
  return anchor ? `${page.href}#${anchor}` : page.href;
}
