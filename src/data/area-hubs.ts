/**
 * Area hub pages. Only hubs listed in HUB_PAGES are built.
 * Facts were checked against each organiser's site. Do not add a price,
 * time or trail that is not there.
 * North Norfolk: 4 December 2026. Norwich and the Broads: 15 December 2026.
 */

import { HUB_SLUGS, type HubSlug } from './areas.ts';
import { breckland, greatYarmouth, southNorfolk, westNorfolk } from './area-hubs-remaining.ts';
import { HOLT_ANCHOR, HUB_PAGES, NORWICH_ANCHOR, WROXHAM_ANCHOR } from './hub-pages.ts';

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
const CHECKED_DEC = '15 December 2026';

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
      href: '/guides/days-out-in-holkham-with-kids/',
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
          { text: 'A longer plan, with the Peacock Lane play area and rainy-day backups, is in our ' },
          { text: 'guide to days out in Holt with kids', href: '/guides/days-out-in-holt-with-kids/' },
          { text: '.' },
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
    {
      id: 'holkham',
      title: 'A day out in Holkham',
      paragraphs: [
        [
          { text: 'Holkham is the big beach and deer park on this coast, two miles from Wells-next-the-Sea. For ' },
          {
            text: 'what to do at Holkham with kids',
            href: '/guides/days-out-in-holkham-with-kids/',
          },
          {
            text: ', including Holkham beach with children, where to park, where to eat and a rainy day, use the guide. It was checked against Holkham’s own pages.',
          },
        ],
      ],
      places: [
        {
          name: 'Days out in Holkham with kids',
          photo: 'holkham-beach',
          text: 'The beach, the park, the Woodland Play Area, parking costs and rainy-day backups.',
          href: '/guides/days-out-in-holkham-with-kids/',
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
      q: 'Where is a good day out in Holkham with kids?',
      a: [
        { text: 'Start with the beach or the park, depending on the weather and how small the children are. ' },
        { text: 'What to do at Holkham with kids', href: '/guides/days-out-in-holkham-with-kids/' },
        {
          text: ' covers Holkham beach with children, Wells beach, where to park, where to eat and a rainy day.',
        },
      ],
    },
    {
      q: 'What can children do in Holt?',
      a: [
        {
          text: 'Holt Country Park has waymarked trails, a children’s play area and sculptures, and it is open 24 hours. Parking is £2.50 for the day. In town, the Owl Trail follows 24 numbered pavement plaques. Holt station, about a mile from the centre, is the end of the North Norfolk Railway and has a play coach for younger children. ',
        },
        { text: 'Our ' },
        { text: 'guide to days out in Holt with kids', href: '/guides/days-out-in-holt-with-kids/' },
        { text: ' has the longer plan.' },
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

const norwich: HubContent = {
  slug: 'norwich',
  title: 'Norwich & Around',
  h1: 'Family days out in Norwich and around',
  description:
    'Family days out in Norwich for ages 0–10: the castle, puppet theatre, city parks, Whitlingham and rainy-day museums around the city.',
  intro:
    'Norwich and the places around it on this site: Costessey, Taverham, Drayton, Hellesdon, Horsham St Faith, Sprowston, Thorpe St Andrew and Reepham, plus Whitlingham Country Park at Trowse. Wroxham, Hoveton and the northern Broads are on The Norfolk Broads page.',
  checked: CHECKED_DEC,
  photo: 'norwich-castle-keep',
  towns: [
    {
      name: 'Norwich',
      photo: 'norwich-castle-keep',
      note: 'Castle, puppet theatre and city parks.',
      href: `#${NORWICH_ANCHOR}`,
    },
    {
      name: 'Reepham',
      photo: 'reepham-market',
      note: 'A market town north-west of the city. ROARR! is at Lenwade, on the way.',
    },
    {
      name: 'Horsham St Faith',
      photo: 'horsham-st-faith',
      note: 'The aviation museum is on Old Norwich Road.',
    },
    {
      name: 'Whitlingham',
      photo: 'whitlingham-broad',
      note: 'Country park at Trowse, on the edge of the city.',
    },
  ],
  venues: [
    {
      name: 'Norwich Castle',
      photo: 'norwich-castle-keep',
      text: 'The museum and keep in the city centre. Open daily, 10am to 5pm. Under-4s are free. The Boudica gallery is closed until 2027.',
      href: 'https://www.norwichcastle.norfolk.gov.uk/article/30295/Opening-times-at-Norwich-Castle',
    },
    {
      name: 'Museum of Norwich',
      photo: 'bridewell-museum-norwich',
      text: 'The Bridewell, in Bridewell Alley. Open Tuesday to Saturday, 10am to 4.30pm. Online prices start at £7.74 for adults and £6.57 for children.',
      href: 'https://www.museums.norfolk.gov.uk/museum-of-norwich',
    },
    {
      name: 'Norwich Puppet Theatre',
      photo: 'norwich-puppet-theatre',
      text: 'A puppet theatre in a medieval church at Whitefriars, NR3 1TN, about a 10-minute walk from the cathedral. Family shows and workshops. Check what is on.',
      href: 'https://puppettheatre.co.uk/',
    },
    {
      name: 'Chapelfield Gardens',
      photo: 'chapelfield-gardens',
      text: 'A city-centre park on Chapelfield East, NR2 1NY, with a play area for toddlers and juniors. The council says there is no parking, and the toilets are currently closed.',
      href: 'https://forms.norwich.gov.uk/directory_record/1000/chapelfield_gardens_nr2_1ny',
    },
    {
      name: 'Eaton Park',
      photo: 'eaton-park',
      text: 'A Green Flag park on South Park Avenue, NR4 7AU. The council lists a play area, crazy golf, a miniature railway and a model boating pond. Parking is charged. Blue Badge parking is free.',
      href: 'https://forms.norwich.gov.uk/directory_record/997/eaton_park_nr4_7au/category/99/parks',
    },
    {
      name: 'Plantation Garden',
      photo: 'plantation-garden',
      text: 'A Victorian garden at 4 Earlham Road, NR2 3DB, open every day. In winter the hours are 9am to 4pm. Admission is a £2 donation. Accompanied children under 16 are free. There is no parking on site.',
      href: 'https://www.plantationgarden.co.uk/visit/',
    },
    {
      name: 'Whitlingham Country Park',
      photo: 'whitlingham-broad',
      text: 'Free to enter, at Whitlingham Lane, Trowse, NR14 8TR. Paths stay open. The Great Broad circuit is 3.7km and suitable for pushchairs. There is a log play area and a £2.50 explorer trail from the café.',
      href: 'https://www.whitlinghamcountrypark.com/faqs',
    },
    {
      name: 'ROARR!',
      photo: 'dinosaur-adventure-lenwade',
      text: 'A dinosaur park at Lenwade, NR9 5JE, between Norwich and Reepham. The park lists rides, trails, indoor play and a splash zone. Ticket prices are on the website.',
      href: 'https://roarr.co.uk/',
    },
    {
      name: 'City of Norwich Aviation Museum',
      photo: 'aviation-museum',
      text: 'Aircraft museum on Old Norwich Road, Horsham St Faith, NR10 3JF. Winter hours from November 2026 are Wednesday, Friday, Saturday and Sunday, 10am to 4pm. Under-5s are free. Closed 19 December to 5 January except 28 and 29 December.',
      href: 'https://www.cnam.org.uk/visit/',
    },
  ],
  evergreen: ['Chapelfield Gardens', 'Eaton Park', 'Whitlingham Country Park', 'Plantation Garden'],
  features: [
    {
      id: NORWICH_ANCHOR,
      title: 'Norwich',
      paragraphs: [
        [
          { text: 'Norwich Castle Museum and Art Gallery is on the castle mound. Norfolk Museums Service says it is open daily, including Sundays, from 10am to 5pm, with last entry at 4.30pm. It closes on Christmas Day, Boxing Day and New Year’s Day, and on Christmas Eve it is open 10am to 2pm. ' },
          { text: 'Opening times', href: 'https://www.norwichcastle.norfolk.gov.uk/article/30295/Opening-times-at-Norwich-Castle' },
          { text: '.' },
        ],
        [
          { text: 'Tickets include the keep and the galleries. Online, an adult is £15.30 and a child aged 4 to 17 is £13.05. On the day those prices are £17 and £14.50. Under-4s are free. Children under 14 must be with an adult. The Boudica and the Romans gallery is closed for redevelopment and is due to reopen in 2027. ' },
          { text: 'Admission prices', href: 'https://www.norwichcastle.norfolk.gov.uk/30296' },
          { text: '.' },
        ],
        [
          { text: 'For under-5s, the castle lists Snap’s Den, a bookable play space in the keep, plus toy buckets from the Rotunda and children’s books in the galleries. Baby changing is on the ground and first floors. The Castle Café has highchairs. ' },
          { text: 'Activities for under-5s', href: 'https://www.norwichcastle.norfolk.gov.uk/article/30334/Activities-for-under-5s-at-Norwich-Castle' },
          { text: '.' },
        ],
        [
          { text: 'Norwich Puppet Theatre is in a medieval church at Whitefriars, NR3 1TN. The theatre says it is one of only three building-based puppet theatres in England, and that its family programme is shows, activities and workshops. It is about a 10-minute walk from Norwich Cathedral. The theatre says the Magdalen car park is permanently closed. Check ' },
          { text: 'what is on', href: 'https://puppettheatre.co.uk/whats-on-2/' },
          { text: ' before you go.' },
        ],
        [
          { text: 'Two city parks are easy with a buggy. ' },
          { text: 'Chapelfield Gardens', href: 'https://forms.norwich.gov.uk/directory_record/1000/chapelfield_gardens_nr2_1ny' },
          { text: ' has a play area for toddlers and juniors. The council says there is no parking and the toilets are currently closed. ' },
          { text: 'Eaton Park', href: 'https://forms.norwich.gov.uk/directory_record/997/eaton_park_nr4_7au/category/99/parks' },
          { text: ' is a Green Flag park for 2025, with a play area, crazy golf, a miniature railway and a model boating pond. Parking is charged, and Blue Badge parking is free.' },
        ],
        [
          { text: 'The Plantation Garden, 4 Earlham Road, calls itself a hidden garden and is open every day of the year: 9am to 6pm from April to September, and 9am to 4pm from October to March. Admission is a donation of £2. Accompanied children under 16 are free. There is no parking at the garden. The entrance, the main lawn and the palm terrace are step-free. There are steps elsewhere. ' },
          { text: 'Visit information', href: 'https://www.plantationgarden.co.uk/visit/' },
          { text: '.' },
        ],
        [
          { text: 'Whitlingham Country Park is at Whitlingham Lane, Trowse, NR14 8TR, on the edge of the city. The charitable trust says the paths are always open and entry is free. The circuit of the Great Broad is about 3.7km, level, and suitable for pushchairs and wheelchairs. There is a log jumble play area at the barbecue site, and a Family Explorer Trail pack for £2.50 from the Flint Barn Café. The café is open 9am to 4pm in the winter season, and closed on Christmas Eve and Christmas Day. Toilets are open during café hours. Car parks are pay and display. The trust points to the operator for the latest prices. ' },
          { text: 'Whitlingham FAQs', href: 'https://www.whitlinghamcountrypark.com/faqs' },
          { text: '.' },
        ],
        [
          { text: 'Further out, ' },
          { text: 'ROARR!', href: 'https://roarr.co.uk/' },
          { text: ' at Lenwade, NR9 5JE, is a dinosaur park. Its own site lists rides, trails, indoor play and a splash zone, and says to book online for the best price. The ' },
          { text: 'City of Norwich Aviation Museum', href: 'https://www.cnam.org.uk/visit/' },
          { text: ' at Old Norwich Road, Horsham St Faith, NR10 3JF, lists winter hours from November 2026 as Wednesday, Friday, Saturday and Sunday, 10am to 4pm, last entry 3pm. Adults are £10, children aged 6 to 16 are £5, and children 5 and under are free. A family ticket is £28. No one under 18 is admitted without an adult. The museum says it is closed from 19 December to 5 January, except 28 and 29 December.' },
        ],
        [
          { text: 'Christmas visits in the city, including Father Christmas at the Museum of Norwich, are in our ' },
          { text: 'Christmas with kids in Norfolk guide', href: '/guides/christmas-with-kids-norfolk-2026/' },
          { text: '.' },
        ],
      ],
      places: [
        {
          name: 'Norwich Castle',
          photo: 'norwich-castle-keep',
          text: 'Museum and keep, open 10am to 5pm. Under-4s free. Snap’s Den is a bookable play space for under-5s.',
          href: 'https://www.norwichcastle.norfolk.gov.uk/article/30334/Activities-for-under-5s-at-Norwich-Castle',
        },
        {
          name: 'Norwich Puppet Theatre',
          photo: 'norwich-puppet-theatre',
          text: 'Family puppet shows in a medieval church at Whitefriars. Check the programme before you go.',
          href: 'https://puppettheatre.co.uk/',
        },
        {
          name: 'Eaton Park',
          photo: 'eaton-park',
          text: 'Green Flag park with a playground, crazy golf, a miniature railway and a model boat pond.',
          href: 'https://forms.norwich.gov.uk/directory_record/997/eaton_park_nr4_7au/category/99/parks',
        },
        {
          name: 'Whitlingham Country Park',
          photo: 'whitlingham-broad',
          text: 'Free country park at Trowse. A 3.7km pushchair circuit of the Great Broad, plus a log play area.',
          href: 'https://www.whitlinghamcountrypark.com/faqs',
        },
      ],
    },
  ],
  faq: [
    {
      q: 'Which places does this Norwich page cover?',
      a: [
        {
          text: 'On this site, Norwich and around is the city plus Costessey, Taverham, Drayton, Hellesdon, Horsham St Faith, Sprowston, Thorpe St Andrew and Reepham, and Whitlingham Country Park at Trowse. Wroxham, Hoveton, Horning and the other Broads villages are on The Norfolk Broads page.',
        },
      ],
    },
    {
      q: 'What can we do in Norwich with kids for free or for very little?',
      a: [
        {
          text: 'Whitlingham Country Park is free to enter. Chapelfield Gardens and Eaton Park have play areas. You pay to park at Eaton and at Whitlingham. The Plantation Garden asks for a £2 donation, and accompanied children under 16 are free. Norwich Castle is free for under-4s. The aviation museum is free for children aged 5 and under.',
        },
      ],
    },
    {
      q: 'Is Norwich Castle suitable for toddlers?',
      a: [
        {
          text: 'The castle has Snap’s Den for under-5s, toy buckets, children’s books, baby changing and highchairs. Under-4s are free. The keep is a historic building, and wheelchair spaces above the ground floor are limited, so check the access page if you are using a buggy.',
        },
      ],
    },
    {
      q: 'What can we do in Norwich with kids when it rains?',
      a: [
        {
          text: 'Norwich Castle, the Museum of Norwich at the Bridewell, Norwich Puppet Theatre when a show is on, and the City of Norwich Aviation Museum on its open days. ROARR! at Lenwade lists indoor play as well as the outdoor park. Check opening days before you set out. The aviation museum’s winter days are Wednesday, Friday, Saturday and Sunday.',
        },
      ],
    },
    {
      q: 'Is Whitlingham on the Broads page?',
      a: [
        {
          text: 'Whitlingham Country Park is at Trowse, on the edge of Norwich, so it is on this page. The northern Broads, with Wroxham and Hoveton as the tourist centre, are on The Norfolk Broads page.',
        },
      ],
    },
  ],
};

const broads: HubContent = {
  slug: 'broads',
  title: 'The Norfolk Broads',
  h1: 'Family days out on the Norfolk Broads',
  description:
    'Family days out on the Norfolk Broads for ages 0–10, with Wroxham and Hoveton as the centre: boat trips, BeWILDerwood, Wroxham Barns and rainy-day backups.',
  intro:
    'The Broads villages on this site: Wroxham and Hoveton on the River Bure, then Horning, Coltishall, Salhouse, Ranworth, South Walsham, Ludham, Potter Heigham, Stalham, Hickling, Acle, Brundall and Beccles. Whitlingham, at Trowse, is on the Norwich page.',
  checked: CHECKED_DEC,
  photo: 'wroxham-bridge',
  towns: [
    {
      name: 'Wroxham',
      photo: 'wroxham-bridge',
      note: 'The bridge, boat trips and the Bure Valley Railway.',
      href: `#${WROXHAM_ANCHOR}`,
    },
    {
      name: 'Hoveton',
      photo: 'bewilderwood-entrance',
      note: 'Across the river from Wroxham. BeWILDerwood and Wroxham Barns.',
      href: `#${WROXHAM_ANCHOR}`,
    },
    {
      name: 'Horning',
      photo: 'horning-staithe',
      note: 'A riverside village downstream of Wroxham.',
    },
    {
      name: 'Coltishall',
      photo: 'coltishall-common',
      note: 'The River Bure by the common.',
    },
    {
      name: 'Salhouse',
      photo: 'salhouse-broad',
      note: 'A free broad between Wroxham and Horning, with a play area.',
    },
    {
      name: 'South Walsham',
      photo: 'fairhaven-water-garden',
      note: 'Fairhaven Woodland and Water Garden.',
    },
    {
      name: 'Ranworth',
      photo: 'ranworth-broad',
      note: 'A Broads Authority visitor centre at the staithe, open in season.',
    },
    {
      name: 'Ludham',
      photo: 'ludham',
      note: 'The village near How Hill and Toad Hole Cottage.',
    },
    {
      name: 'Potter Heigham',
      photo: 'potter-heigham-bridge',
      note: 'The low bridge where boats queue to pass.',
    },
    {
      name: 'Stalham',
      photo: 'stalham-staithe',
      note: 'Museum of the Broads at the staithe. Closed until 20 March 2027.',
    },
    {
      name: 'Hickling',
      photo: 'hickling-broad',
      note: 'Norfolk Wildlife Trust reserve on Hickling Broad.',
    },
  ],
  venues: [
    {
      name: 'BeWILDerwood',
      photo: 'bewilderwood-entrance',
      text: 'An outdoor adventure park on Horning Road, Hoveton, NR12 8JW. Under 92cm is free. The opening-times page lists the park as closed from 15 to 31 December 2026.',
      href: 'https://bewilderwood.co.uk/norfolk/',
    },
    {
      name: 'Wroxham Barns',
      photo: 'wroxham-barns',
      text: 'Shops, cafés and indoor soft play at Hoveton, open daily. The Adventure Farm is closed until Saturday 16 January, except Christmas Experience dates. Soft play is 10am to 3pm.',
      href: 'https://www.wroxhambarns.co.uk/plan-your-visit/opening-times/',
    },
    {
      name: 'Broads Tours',
      photo: 'wroxham-bridge',
      text: 'Passenger boat trips from The Bridge, Wroxham, NR12 8RX. Trips are seasonal. On selected one-hour cruises, up to two children go free with a paying adult.',
      href: 'https://www.broadstours.co.uk/norfolk-broads-river-trips/',
    },
    {
      name: 'Bure Valley Railway',
      photo: 'wroxham-bvr-station',
      text: 'A narrow-gauge railway between Aylsham and Wroxham, about 45 minutes each way. Free parking at both stations. December 2026 is special trains rather than the ordinary timetable.',
      href: 'https://www.burevalleyrailway.co.uk/',
    },
    {
      name: 'Fairhaven Woodland and Water Garden',
      photo: 'fairhaven-water-garden',
      text: '136 acres at School Road, South Walsham, NR13 6DZ, open daily 9am to 4pm. Adults £12 and children aged 4 to 16 £6.50, including a voluntary donation. Under-4s free. Boat trips run April to October.',
      href: 'https://www.fairhavengarden.co.uk/',
    },
    {
      name: 'Salhouse Broad',
      photo: 'salhouse-broad',
      text: 'Free to enter, between Wroxham and Horning. A boardwalk, a play area and a walk along the southern side. Parking at Lower Street is £3.60 for up to two hours or £5 for the day.',
      href: 'https://www.salhousebroad.org.uk/faqs.html',
    },
    {
      name: 'Museum of the Broads',
      photo: 'museum-of-the-broads',
      text: 'At the Poor’s Staithe, Stalham, NR12 9DA. Under-12s are free. The museum is closed for winter and reopens on Saturday 20 March 2027.',
      href: 'https://www.museumofthebroads.org.uk/',
    },
    {
      name: 'Toad Hole Cottage',
      photo: 'toad-hole-cottage',
      text: 'A tiny Victorian marshman’s cottage at How Hill, Ludham, NR29 5PG. The Broads Authority opens it from Easter until the end of October, with the Electric Eel boat trip in those months.',
      href: 'https://www.broads-authority.gov.uk/looking-after/managing-land-and-water/recreation-and-tourism/visitor-centres',
    },
    {
      name: 'Hoveton and Wroxham station',
      photo: 'hoveton-wroxham-station',
      text: 'The Bittern Line station for the two villages. BeWILDerwood says it is about 15 minutes from Norwich and 1.9 miles from the park.',
      href: 'https://bewilderwood.co.uk/norfolk/plan-your-visit/directions/',
    },
    {
      name: 'Hickling Broad',
      photo: 'hickling-broad',
      text: 'A Norfolk Wildlife Trust nature reserve. The Trust has a separate page for boat trips from Hickling. Check it for dates before you go.',
      href: 'https://www.norfolkwildlifetrust.org.uk/BoatTrips/hickling-broad-boat-trips',
    },
  ],
  evergreen: ['Fairhaven Woodland and Water Garden', 'Salhouse Broad', 'Wroxham Barns'],
  features: [
    {
      id: WROXHAM_ANCHOR,
      title: 'Wroxham and Hoveton',
      paragraphs: [
        [
          {
            text: 'Wroxham and Hoveton face each other across the River Bure. The Bure Valley Railway’s own day-out article calls Wroxham the capital of the Broads. The road bridge is the landmark, and most family visits start on one bank or the other: boats at Wroxham, BeWILDerwood and Wroxham Barns at Hoveton. ',
          },
          {
            text: 'Bure Valley Railway',
            href: 'https://www.burevalleyrailway.co.uk/blog/a-day-out-on-the-railway/',
          },
          { text: '.' },
        ],
        [
          { text: 'BeWILDerwood is on Horning Road, Hoveton, NR12 8JW, about 1.5 miles from the double mini roundabout if you are coming from Wroxham. It is an outdoor adventure park, with treehouses, slides, zip wires, crafts and storytelling. Parking is free. Tickets are by height. Under 92cm is free. Children 92 to 105cm are from £20.95 to £24.50, and anyone over 105cm is from £22.95 to £26.50. Wheelchair users are free, and a carer ticket is free with the proof the park lists, including DLA, PIP, an Access Card or a Blue Badge. The opening-times page lists the park as closed on 15 December 2026 and on every day through 31 December. Check that page for the next open day. The membership page talks about visits between February and October, which is not a published reopening date. ' },
          { text: 'BeWILDerwood', href: 'https://bewilderwood.co.uk/norfolk/' },
          { text: ' · ' },
          { text: 'Day tickets', href: 'https://bewilderwood.co.uk/norfolk/tickets/day-tickets/' },
          { text: ' · ' },
          { text: 'Opening times', href: 'https://bewilderwood.co.uk/norfolk/plan-your-visit/opening-times/' },
          { text: '.' },
        ],
        [
          { text: 'The same directions page says the nearest station is Hoveton and Wroxham, about 15 minutes from Norwich on the Sheringham train, and 1.9 miles from the park. The Konect bus 5B from Norwich is described as stopping at the park. ' },
          { text: 'Directions', href: 'https://bewilderwood.co.uk/norfolk/plan-your-visit/directions/' },
          { text: '.' },
        ],
        [
          { text: 'Wroxham Barns says the Adventure Farm, with the animals and the outdoor adventure play, is closed for the winter until Saturday 16 January, except on Christmas Experience dates. The Play Barn Café and indoor soft play stay open daily, 10am to 3pm. The shopping village is open 10am to 4pm, though individual shops vary, and the Courtyard Café is open daily, 10am to 4pm. Parking on site is free. ' },
          { text: 'Opening times', href: 'https://www.wroxhambarns.co.uk/plan-your-visit/opening-times/' },
          { text: '. Dates and prices we have already checked for the Christmas Experience are in our ' },
          { text: 'Christmas guide', href: '/guides/christmas-with-kids-norfolk-2026/' },
          { text: '.' },
        ],
        [
          { text: 'Broads Tours runs commented passenger trips from The Bridge, Wroxham, NR12 8RX. The timetable is seasonal, so check it before a winter visit. Their special-offers page says that on selected one-hour cruises, up to two children go free with each paying adult, and further children are £5. Their conditions say a child ticket is for ages 5 to 15, and under-5s go free. Boarding uses steps. The Belle of the Broads can take one manual wheelchair and the Queen of the Broads can take two, and those spaces have to be booked. ' },
          { text: 'River trips', href: 'https://www.broadstours.co.uk/norfolk-broads-river-trips/' },
          { text: ' · ' },
          { text: 'Special offers', href: 'https://www.broadstours.co.uk/broads-tours-special-offers/' },
          { text: '.' },
        ],
        [
          { text: 'The Bure Valley Railway is the narrow-gauge line between Aylsham and Wroxham. The railway says the full round trip is 18 miles and about 45 minutes each way, through Brampton, Buxton and Coltishall, and that parking is free at Aylsham and Wroxham stations. On the 2026 fare table, a return or rover is £25 for an adult and £12.50 for a child aged 4 to 15. Under-4s are free, up to two with each paying adult. A family return for two adults and two children is £60. The December 2026 calendar marks 28 to 31 December as a brown service. The same page lists the Noël Night Train on 17 and 18 December, the Festive Express from 19 to 24 December (a 30-minute ride from Aylsham, with Santa, a gift and a snack box) and the Mince Pie Special from 27 December 2026 to 3 January 2027. Special-event prices are on those pages, not in the ordinary fare table. ' },
          { text: 'Bure Valley Railway', href: 'https://www.burevalleyrailway.co.uk/' },
          { text: ' · ' },
          { text: 'Timetable', href: 'https://www.burevalleyrailway.co.uk/plan-your-trip/timetable/' },
          { text: ' · ' },
          { text: '2026 fares', href: 'https://www.burevalleyrailway.co.uk/plan-your-trip/ticket-prices/' },
          { text: '.' },
        ],
        [
          { text: 'The Broads Authority’s Hoveton visitor centre is on Station Road, Hoveton, NR12 8UR. With the centres at How Hill and Ranworth, it is open from Easter until the end of October. From April to October the Hoveton centre runs a wildlife trip on Ra, a solar boat, towards Coltishall and back. It is closed in December. ' },
          { text: 'Visitor centres', href: 'https://www.broads-authority.gov.uk/looking-after/managing-land-and-water/recreation-and-tourism/visitor-centres' },
          { text: '.' },
        ],
        [
          { text: 'If you want water without a ticket, Salhouse Broad is free to walk into, between Wroxham and Horning. Fairhaven at South Walsham is open every day through the winter, though its boat trips are April to October. Both are below.' },
        ],
      ],
      places: [
        {
          name: 'BeWILDerwood',
          photo: 'bewilderwood-entrance',
          text: 'Outdoor adventure park at Hoveton. Under 92cm free. Listed as closed 15 to 31 December 2026.',
          href: 'https://bewilderwood.co.uk/norfolk/plan-your-visit/opening-times/',
        },
        {
          name: 'Wroxham Barns',
          photo: 'wroxham-barns',
          text: 'Indoor soft play daily, 10am to 3pm. The farm itself is closed until Saturday 16 January, except Christmas Experience dates.',
          href: 'https://www.wroxhambarns.co.uk/plan-your-visit/opening-times/',
        },
        {
          name: 'Broads Tours',
          photo: 'wroxham-bridge',
          text: 'Boat trips from the bridge at Wroxham. Seasonal timetable. Selected one-hour cruises let two children go free with a paying adult.',
          href: 'https://www.broadstours.co.uk/norfolk-broads-river-trips/',
        },
        {
          name: 'Bure Valley Railway',
          photo: 'wroxham-bvr-station',
          text: 'Narrow-gauge trains between Aylsham and Wroxham. In late December 2026 the listed trips are the special trains, not the ordinary timetable.',
          href: 'https://www.burevalleyrailway.co.uk/plan-your-trip/timetable/',
        },
      ],
    },
  ],
  faq: [
    {
      q: 'Which places does this Broads page cover?',
      a: [
        {
          text: 'Wroxham, Hoveton, Horning, Coltishall, Salhouse, Ranworth, South Walsham, Ludham, Potter Heigham, Stalham, Hickling, Acle, Brundall and Beccles. Whitlingham Country Park is on the Norwich page, because it sits at Trowse on the edge of the city.',
        },
      ],
    },
    {
      q: 'What can children do in Wroxham and Hoveton?',
      a: [
        {
          text: 'BeWILDerwood and Wroxham Barns are at Hoveton. Broads Tours runs boat trips from the bridge at Wroxham, and the Bure Valley Railway runs between Wroxham and Aylsham. In December 2026 BeWILDerwood is listed as closed, the Barns farm is closed except Christmas Experience dates, and the railway’s ordinary timetable is replaced by special trains. Indoor soft play at Wroxham Barns is open daily, 10am to 3pm.',
        },
      ],
    },
    {
      q: 'Is BeWILDerwood open in December 2026?',
      a: [
        {
          text: 'Its opening-times page lists the Norfolk park as closed on 15 December 2026 and on each day through 31 December. Check that page for the next open day. We checked it on 15 December 2026.',
        },
      ],
    },
    {
      q: 'What can we do on the Broads with kids when it rains?',
      a: [
        {
          text: 'Wroxham Barns has indoor soft play, open daily from 10am to 3pm through this winter. The Museum of the Broads at Stalham is the other indoor stop, with a play boat and dressing up, but it is closed until Saturday 20 March 2027 and under-12s are free when it reopens. Fairhaven’s garden stays open daily, which suits a dry spell or light rain more than a downpour. The visitor centres at Hoveton, Ranworth and How Hill are closed from the end of October until Easter.',
        },
      ],
    },
    {
      q: 'Can we take a boat trip in winter?',
      a: [
        {
          text: 'Broads Tours publishes a seasonal timetable from Wroxham, so check it before you go. Fairhaven’s daily boat trips run from April to October. The Museum of the Broads runs boats on the days it is open, and it is closed until 20 March 2027. The Broads Authority’s trips from Hoveton, Ranworth and How Hill run between April and October.',
        },
      ],
    },
  ],
};

export const HUB_CONTENT: Partial<Record<HubSlug, HubContent>> = {
  norwich,
  'north-norfolk': northNorfolk,
  broads,
  'great-yarmouth-east-coast': greatYarmouth,
  'west-norfolk': westNorfolk,
  breckland,
  'south-norfolk': southNorfolk,
};

const INDEX_COPY: Record<HubSlug, { title: string; photo: string; summary?: string }> = {
  norwich: {
    title: 'Norwich & Around',
    photo: 'norwich-castle-keep',
    summary: 'Castle, parks, puppet theatre and Whitlingham, plus Reepham and Horsham St Faith.',
  },
  'north-norfolk': {
    title: 'North Norfolk',
    photo: 'holkham-beach',
    summary: 'Coast from Holme-next-the-Sea to Happisburgh, plus Holt, Fakenham and Aylsham.',
  },
  broads: {
    title: 'The Norfolk Broads',
    photo: 'wroxham-bridge',
    summary: 'Wroxham and Hoveton, boat trips, BeWILDerwood and the northern Broads villages.',
  },
  'great-yarmouth-east-coast': {
    title: 'Great Yarmouth & East Coast',
    photo: 'great-yarmouth-beach',
    summary: 'The seafront, Gorleston beach, and the coast up to Horsey.',
  },
  'west-norfolk': {
    title: 'West Norfolk',
    photo: 'hunstanton-green-bandstand',
    summary: 'King’s Lynn, Hunstanton, Sandringham, Castle Rising and Oxburgh.',
  },
  breckland: {
    title: 'Breckland & Thetford Forest',
    photo: 'high-lodge-thetford-forest',
    summary: 'High Lodge, Thetford, Watton and Dereham.',
  },
  'south-norfolk': {
    title: 'South Norfolk',
    photo: 'wymondham-abbey',
    summary: 'Wymondham, Diss, Banham Zoo and Bressingham.',
  },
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
