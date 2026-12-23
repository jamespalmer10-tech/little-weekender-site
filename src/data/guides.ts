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
  /** Short index-page summary. */
  summary: string;
  /** Key in src/data/listing-photos.json. */
  photo: string;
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
    summary: 'Santa grottoes, panto, markets and festive days out, with dates checked against the organisers’ pages.',
    photo: 'norwich-christmas-lights',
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
    summary: 'The beach, the park, where to park and eat, and a rainy-day plan for a family day at Holkham.',
    photo: 'holkham-beach',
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
    summary: 'Holt Country Park, the Owl Trail, the steam railway, play areas, parking and rainy-day backups.',
    photo: 'holt-market-place',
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
    summary: 'Play parks, the Abbey, heritage trains, nature walks, swimming, parking costs and rainy-day ideas.',
    photo: 'wymondham-abbey',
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
    summary: 'Indoor museums, SEA LIFE, libraries, swimming and play barns, grouped by area for a wet day out.',
    photo: 'norwich-castle-keep',
  },
];
