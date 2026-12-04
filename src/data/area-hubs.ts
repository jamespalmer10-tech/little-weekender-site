/**
 * Area hub pages. Only hubs listed in HUB_PAGES are built.
 * Facts on the North Norfolk page were checked against each organiser's
 * site on 4 December 2026. Do not add a price, time or trail that is not there.
 */

import { HUB_SLUGS, type HubSlug } from './areas.ts';
import { HOLT_ANCHOR, HUB_PAGES } from './hub-pages.ts';

export interface TextRun {
  text: string;
  href?: string;
}

export interface AreaTown {
  name: string;
  photo: string;
  note?: string;
  href?: string;
}

export interface AreaVenue {
  name: string;
  photo: string;
  text: string;
  href: string;
}

export interface AreaFeature {
  id: string;
  title: string;
  paragraphs: TextRun[][];
  places: AreaVenue[];
}

export interface AreaFaq {
  q: string;
  a: TextRun[];
}

export interface AreaIndexTile {
  slug: HubSlug;
  title: string;
  photo: string;
  href: string | null;
  summary?: string;
}

export interface HubContent {
  slug: HubSlug;
  title: string;
  h1: string;
  description: string;
  intro: string;
  checked: string;
  photo: string;
  towns: AreaTown[];
  venues: AreaVenue[];
  evergreen: string[];
  features: AreaFeature[];
  faq: AreaFaq[];
}

export function countLabel(count: number, place: string): string {
  const noun = count === 1 ? 'thing' : 'things';
  return `${count} ${noun} on in ${place}`;
}

export function faqPlainText(answer: TextRun[]): string {
  return answer.map((run) => run.text).join('');
}

const CHECKED = '4 December 2026';

const northNorfolk: HubContent = {
  slug: 'north-norfolk',
  title: 'North Norfolk',
  h1: 'Family days out in North Norfolk',
  description:
    'Family days out in North Norfolk for ages 0–10, from Holme-next-the-Sea to Happisburgh and inland to Holt, Fakenham, Aylsham and Walsingham.',
  intro:
    'The coast from Holme-next-the-Sea to Happisburgh, including Brancaster, Burnham Market, Burnham Overy Staithe, Holkham, Wells-next-the-Sea, Blakeney, Morston, Cley, Sheringham, Cromer, Overstrand and Mundesley, plus inland Holt, Fakenham, Aylsham and Walsingham.',
  checked: CHECKED,
  photo: 'holkham-beach',
  towns: [
    {
      name: 'Holt',
      photo: 'holt-market-place',
      note: 'Country park, the owl trail and the steam railway.',
      href: `#${HOLT_ANCHOR}`,
    },
    {
      name: 'Burnham Market',
      photo: 'burnham-market',
    },
    {
      name: 'Holkham',
      photo: 'holkham-hall',
      note: 'Beach, park and hall.',
      href: '/guides/days-out-in-holkham-with-kids',
    },
    {
      name: 'Wells-next-the-Sea',
      photo: 'wells-beach-huts',
      note: 'Beach huts and pines at Beach Road.',
    },
    {
      name: 'Blakeney',
      photo: 'blakeney-quay',
    },
    {
      name: 'Sheringham',
      photo: 'sheringham-christmas-decorations',
      note: 'A Victorian seaside town on the Poppy Line.',
    },
    {
      name: 'Cromer',
      photo: 'cromer-pier',
      note: 'Home of the pier and the Pavilion Theatre.',
    },
    {
      name: 'Fakenham',
      photo: 'fakenham-market',
      note: 'Market town, with Pensthorpe on Pensthorpe Road.',
    },
    {
      name: 'Aylsham',
      photo: 'aylsham-market-place',
      note: 'Inland town. Blickling Estate uses an Aylsham address.',
    },
    {
      name: 'Walsingham',
      photo: 'walsingham',
    },
  ],
  venues: [
    {
      name: 'Pensthorpe',
      photo: 'pensthorpe-flamingos',
      text: 'A nature reserve on Pensthorpe Road, Fakenham, with gardens, wetland trails, outdoor play and indoor play at Hootz House.',
      href: 'https://pensthorpe.com/',
    },
    {
      name: 'Blickling Estate',
      photo: 'blickling-hall-christmas',
      text: 'A National Trust estate at Blickling, Aylsham: a Jacobean house, formal gardens and parkland.',
      href: 'https://www.nationaltrust.org.uk/visit/norfolk/blickling-estate',
    },
    {
      name: 'Holkham',
      photo: 'holkham-hall',
      text: 'An estate at Holkham with a hall, deer park, walled garden, nature reserve and a beach backed by dunes and pines.',
      href: 'https://www.holkham.co.uk/',
    },
    {
      name: 'Sheringham Park',
      photo: 'sheringham-park',
      text: 'A National Trust landscape park at Upper Sheringham, designed by Humphry Repton, with woodland, a wild garden and coastal views.',
      href: 'https://www.nationaltrust.org.uk/visit/norfolk/sheringham-park',
    },
    {
      name: 'North Norfolk Railway',
      photo: 'sheringham-station',
      text: 'A volunteer-run heritage railway between Sheringham and Holt, through the north Norfolk coast.',
      href: 'https://nnrailway.co.uk/',
    },
    {
      name: 'Cromer Pier',
      photo: 'cromer-pier',
      text: 'The iron pier at Cromer, opened on 8 June 1901, with the Pavilion Theatre at the seaward end.',
      href: 'https://www.cromerpier.co.uk/',
    },
    {
      name: 'Holt Country Park',
      photo: 'holt-country-park',
      text: '100 acres of mixed woodland on the edge of Holt, open 24 hours, with waymarked trails, a play area and sculptures.',
      href: 'https://www.north-norfolk.gov.uk/tasks/your-community/find-out-about-holt-country-park/',
    },
    {
      name: 'Wells Beach',
      photo: 'wells-beach-huts',
      text: 'A sandy beach at Wells-next-the-Sea, with beach huts backed by pines and the Beach Café next to the Beach Road car park.',
      href: 'https://www.holkham.co.uk/visit/wells-next-the-sea-beach/',
    },
  ],
  evergreen: ['Holt Country Park', 'Wells Beach', 'Sheringham Park', 'Cromer Pier'],
  features: [
    {
      id: HOLT_ANCHOR,
      title: 'Holt',
      paragraphs: [
        [
          {
            text: 'Holt sits inland from the coast. It is a Georgian market town: the North Norfolk Railway’s ',
          },
          {
            text: 'account of Holt station',
            href: 'https://nnrailway.co.uk/portfolio-items/holt-station/',
          },
          {
            text: ' says a fire on 1 May 1708 destroyed most of the medieval town, and that many of the houses were built afterwards.',
          },
        ],
        [
          { text: 'Holt Town Council still lists the ' },
          { text: 'Holt Owl Trail', href: 'https://www.holttowncouncil.gov.uk/about-holt/activities-and-entertainment/' },
          {
            text: ' as a walk around the Georgian town centre. Find any of the 24 numbered pavement plaques and follow the way the owl on the plaque is facing. The trail’s own site, ',
          },
          { text: 'holtowltrail.co.uk', href: 'https://www.holtowltrail.co.uk/' },
          { text: `, has a note for each plaque. We checked the town council page and the trail site on ${CHECKED}.` },
        ],
        [
          { text: 'Holt Country Park is about a mile south of the town, on the east side of the B1149, according to the council’s ' },
          {
            text: '2025 annual review',
            href: 'https://www.north-norfolk.gov.uk/media/11944/hcp-annual-review-2025.pdf',
          },
          { text: '. ' },
          {
            text: 'North Norfolk District Council',
            href: 'https://www.north-norfolk.gov.uk/tasks/your-community/find-out-about-holt-country-park/',
          },
          {
            text: ' describes it as 100 acres of mixed woodland and a Green Flag park, on the edge of the Norfolk Coast Area of Outstanding Natural Beauty. It is open 24 hours a day. The council lists waymarked trails, a picnic area, a children’s play area, sculptures and carvings, a sensory garden, an easy-access trail and toilets. The car park is £2.50 for the day, by cash (no change on site), card, or the council’s parking app. Hetty’s House Tea Room is in the park.',
          },
        ],
        [
          { text: 'Holt station is the western terminus of the ' },
          { text: 'North Norfolk Railway', href: 'https://nnrailway.co.uk/' },
          {
            text: ', the heritage line from Sheringham. The railway says the station is about a mile from the town centre, around a 30-minute walk, and that Sanders Coaches buses stop on the main road by the station entrance. The station is a recreated Midland and Great Northern country station. For children there is a play coach just off Platform 1, with a play train, and two model railways. Toilets on Platform 1 include an accessible toilet and baby changing. The buffet and gift shop are usually open from 10am to 5pm. The 1930s Railway Cottage is open on most days in the main season, April to October. Younger visitors can ask the station team for Morgan’s Explorers activity sheets, which the railway describes as free.',
          },
        ],
      ],
      places: [
        {
          name: 'Holt Country Park',
          photo: 'holt-country-park',
          text: 'Woodland park on the edge of Holt, open 24 hours, with trails, a play area and sculptures. Parking is £2.50 for the day.',
          href: 'https://www.north-norfolk.gov.uk/tasks/your-community/find-out-about-holt-country-park/',
        },
        {
          name: 'Holt station',
          photo: 'holt-station',
          text: 'The North Norfolk Railway’s western terminus, about a mile from the town centre, with a play coach for younger children.',
          href: 'https://nnrailway.co.uk/portfolio-items/holt-station/',
        },
      ],
    },
  ],
  faq: [
    {
      q: 'Which places does this North Norfolk page cover?',
      a: [
        {
          text: 'On this site, North Norfolk is the coast from Holme-next-the-Sea to Happisburgh, including Brancaster, Burnham Market, Burnham Overy Staithe, Holkham, Wells-next-the-Sea, Blakeney, Morston, Cley, Sheringham, Cromer, Overstrand and Mundesley, plus inland Holt, Fakenham, Aylsham and Walsingham. Broads villages such as Wroxham, Hoveton and Horning are in The Norfolk Broads, not on this page.',
        },
      ],
    },
    {
      q: 'What can children do in Holt?',
      a: [
        {
          text: 'Holt Country Park has waymarked trails, a children’s play area and sculptures, and it is open 24 hours. Parking is £2.50 for the day. In town, the Owl Trail follows 24 numbered pavement plaques. Holt station, about a mile from the centre, is the end of the North Norfolk Railway and has a play coach for younger children.',
        },
      ],
    },
    {
      q: 'Is the Holt Owl Trail still there?',
      a: [
        {
          text: `Holt Town Council’s activities page still describes it, and holtowltrail.co.uk still lists the 24 plaques. We checked both on ${CHECKED}.`,
        },
      ],
    },
    {
      q: 'Is Holt Country Park open all day?',
      a: [
        {
          text: 'Yes. North Norfolk District Council says Holt Country Park is open 24 hours a day, 7 days a week. The car park costs £2.50 for the day.',
        },
      ],
    },
  ],
};

export const HUB_CONTENT: Partial<Record<HubSlug, HubContent>> = {
  'north-norfolk': northNorfolk,
};

const INDEX_COPY: Record<HubSlug, { title: string; photo: string; summary?: string }> = {
  norwich: { title: 'Norwich & Around', photo: 'norwich-castle-keep' },
  'north-norfolk': {
    title: 'North Norfolk',
    photo: 'holkham-beach',
    summary: 'Coast from Holme-next-the-Sea to Happisburgh, plus Holt, Fakenham and Aylsham.',
  },
  broads: { title: 'The Norfolk Broads', photo: 'wroxham-bridge' },
  'great-yarmouth-east-coast': { title: 'Great Yarmouth & East Coast', photo: 'great-yarmouth-beach' },
  'west-norfolk': { title: 'West Norfolk', photo: 'hunstanton-green-bandstand' },
  breckland: { title: 'Breckland & Thetford Forest', photo: 'high-lodge-thetford-forest' },
  'south-norfolk': { title: 'South Norfolk', photo: 'wymondham-abbey' },
};

export function areaIndex(): AreaIndexTile[] {
  return HUB_SLUGS.map((slug) => {
    const copy = INDEX_COPY[slug];
    const page = HUB_PAGES[slug];
    return {
      slug,
      title: copy.title,
      photo: copy.photo,
      href: page?.href ?? null,
      summary: copy.summary,
    };
  });
}

/** Hubs with both a public URL and page content. The build stops if a URL has no content. */
export function publishedHubs(): HubContent[] {
  const pages: HubContent[] = [];
  for (const slug of HUB_SLUGS) {
    if (!HUB_PAGES[slug]) continue;
    const content = HUB_CONTENT[slug];
    if (!content) {
      throw new Error(`Hub "${slug}" is linked from search but has no page content.`);
    }
    pages.push(content);
  }
  return pages;
}

export function evergreenVenues(hub: HubContent): AreaVenue[] {
  const wanted = new Set(hub.evergreen);
  return hub.venues.filter((venue) => wanted.has(venue.name));
}
