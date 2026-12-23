import type { HubSlug } from './areas.ts';

export interface GuidePlace {
  id: string;
  name: string;
  href: string;
  place: string;
  town: string;
  hub: HubSlug;
  lat: number;
  lng: number;
}

/** Map pins for guide pages. Live hub pages are listed in src/data/hub-pages.ts. */
export const GUIDES: readonly GuidePlace[] = [
  {
    id: 'christmas-with-kids-norfolk-2026',
    name: 'Christmas with kids in Norfolk, 2026',
    href: '/guides/christmas-with-kids-norfolk-2026/',
    place: 'Norwich',
    town: 'Norwich',
    hub: 'norwich',
    lat: 52.6309,
    lng: 1.2974,
  },
  {
    id: 'days-out-in-holkham-with-kids',
    name: 'Days out in Holkham with kids',
    href: '/guides/days-out-in-holkham-with-kids/',
    place: 'Holkham',
    town: 'Holkham',
    hub: 'north-norfolk',
    lat: 52.9503,
    lng: 0.8142,
  },
  {
    id: 'days-out-in-holt-with-kids',
    name: 'Days out in Holt with kids',
    href: '/guides/days-out-in-holt-with-kids/',
    place: 'Holt',
    town: 'Holt',
    hub: 'north-norfolk',
    lat: 52.9063,
    lng: 1.0883,
  },
  {
    id: 'things-to-do-in-wymondham-with-kids',
    name: 'Things to do in Wymondham with kids',
    href: '/guides/things-to-do-in-wymondham-with-kids/',
    place: 'Wymondham',
    town: 'Wymondham',
    hub: 'south-norfolk',
    lat: 52.5708,
    lng: 1.1155,
  },
  {
    id: 'rainy-day-things-to-do-norfolk-with-kids',
    name: 'Rainy-day things to do in Norfolk with kids',
    href: '/guides/rainy-day-things-to-do-norfolk-with-kids/',
    place: 'Norwich',
    town: 'Norwich',
    hub: 'norwich',
    lat: 52.6309,
    lng: 1.2974,
  },
];
