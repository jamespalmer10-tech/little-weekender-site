/**
 * West Norfolk, Great Yarmouth and the east coast, Breckland, and South Norfolk.
 * Facts were checked on each organiser’s own site on 15 December 2026.
 */

import type { HubContent } from './area-hubs.ts';
import { GORLESTON_ANCHOR, KINGS_LYNN_ANCHOR, THETFORD_ANCHOR, WYMONDHAM_ANCHOR } from './hub-pages.ts';

const CHECKED = '15 December 2026';

const holkham: HubContent['features'][number]['paragraphs'][number] = [
  { text: 'For the beach, the hall and the park, see ' },
  { text: 'days out in Holkham with kids', href: '/guides/days-out-in-holkham-with-kids/' },
  { text: '.' },
];

export const westNorfolk: HubContent = {
  slug: 'west-norfolk',
  title: 'West Norfolk',
  h1: 'Family days out in West Norfolk',
  description:
    'Family days out in West Norfolk for ages 0–10, from King’s Lynn and Castle Rising to Hunstanton, Sandringham, Oxburgh and Bircham.',
  intro:
    'King’s Lynn, Hunstanton, Heacham, Snettisham, Sandringham, Castle Rising, Downham Market, Oxburgh and Bircham. The coast from Holme-next-the-Sea eastwards, including Holkham, is on the North Norfolk page.',
  checked: CHECKED,
  photo: 'hunstanton-green-bandstand',
  towns: [
    {
      name: 'King’s Lynn',
      photo: 'kings-lynn-town-hall',
      note: 'Town Hall, Lynn Museum and The Walks.',
      href: `#${KINGS_LYNN_ANCHOR}`,
    },
    {
      name: 'Hunstanton',
      photo: 'hunstanton-green-bandstand',
      note: 'The green, the beach and SEA LIFE.',
    },
    {
      name: 'Heacham',
      photo: 'heacham-beach',
      note: 'A beach south of Hunstanton.',
    },
    {
      name: 'Sandringham',
      photo: 'sandringham-house',
      note: 'The house is closed until 2027. The parkland stays open.',
    },
    {
      name: 'Castle Rising',
      photo: 'castle-rising',
      note: 'A Norman keep, open Wednesday to Sunday in winter.',
    },
    {
      name: 'Downham Market',
      photo: 'downham-market-clock',
      note: 'A market town on the railway south of King’s Lynn.',
    },
    {
      name: 'Oxburgh',
      photo: 'oxburgh-hall',
      note: 'A moated National Trust hall near Swaffham.',
    },
    {
      name: 'Bircham',
      photo: 'bircham-windmill',
      note: 'The windmill is closed until 25 March 2027.',
    },
  ],
  venues: [
    {
      name: 'Stories of Lynn',
      photo: 'kings-lynn-town-hall',
      text: 'In King’s Lynn Town Hall, Saturday Market Place, PE30 5DQ. Open 10am to 4.30pm, seven days, last admission 4pm. Closed 24 to 28 December 2026 and 1 January 2027. Adult £3.95, child £1.95.',
      href: 'https://www.storiesoflynn.co.uk/visit-us/',
    },
    {
      name: 'Lynn Museum',
      photo: 'lynn-museum',
      text: 'Market Street, King’s Lynn, PE30 1NL. Open 10am to 5pm, Tuesday to Saturday. Admission is free from 1 October 2026 to 31 March 2027. The galleries include Seahenge.',
      href: 'https://www.museums.norfolk.gov.uk/lynn-museum',
    },
    {
      name: 'The Walks',
      photo: 'the-walks-kings-lynn',
      text: 'A Green Flag park in the centre of King’s Lynn. Open at all times, with no charge to go in. Play areas for under-12s and over-12s, plus a parkour unit and a multi-use games area.',
      href: 'https://www.west-norfolk.gov.uk/info/20067/parks_and_gardens/409/the_walks',
    },
    {
      name: 'SEA LIFE Hunstanton',
      photo: 'sealife-hunstanton',
      text: 'Book a time online. Under-2s go free and still need a ticket. Children aged 15 and under need an adult aged 18 or over with them. Online adult tickets were from £16 on the day we checked.',
      href: 'https://www.visitsealife.com/hunstanton/tickets-prices/',
    },
    {
      name: 'Sandringham Estate',
      photo: 'sandringham-house',
      text: 'The House and Gardens are closed for 2026. The Royal Parkland and courtyard are free to enter all year, and parking is charged. The children’s play area is open daily from dawn until dusk.',
      href: 'https://sandringhamestate.co.uk/visit/ticket-prices-opening-times/',
    },
    {
      name: 'Castle Rising Castle',
      photo: 'castle-rising',
      text: 'Lynn Road, Castle Rising, PE31 6AH. From 2 November to 31 March it is open Wednesday to Sunday, 10am to 4pm, and closed 24 to 26 December. Adults £6, children £4, under-5s free.',
      href: 'https://www.castlerising.co.uk/visit-us/',
    },
    {
      name: 'Oxburgh Hall',
      photo: 'oxburgh-hall',
      text: 'A moated National Trust house at Oxborough, PE33 9PS. On 15 December the hall was open 10.30am to 3pm, last entry 2.15pm. Under-5s are free. Parking is free. Take care by the moat.',
      href: 'https://www.nationaltrust.org.uk/visit/norfolk/oxburgh-estate',
    },
    {
      name: 'Bircham Windmill',
      photo: 'bircham-windmill',
      text: 'Snettisham Road, Great Bircham, PE31 6SJ. Closed until 25 March 2027. When it reopens, the bakery, tea rooms and gift shop are free to enter. Mill admission is listed as £7.25 for adults and £5 for children aged 4 to 15.',
      href: 'https://www.birchamwindmill.co.uk/openprice.html',
    },
  ],
  evergreen: ['The Walks', 'Lynn Museum', 'Stories of Lynn', 'Sandringham Estate'],
  features: [
    {
      id: KINGS_LYNN_ANCHOR,
      title: 'King’s Lynn',
      paragraphs: [
        [
          { text: 'Stories of Lynn is in King’s Lynn Town Hall on the Saturday Market Place, PE30 5DQ. It is open 10am to 4.30pm, seven days a week, with last admission at 4pm. It is closed from 24 to 28 December 2026 inclusive, and on 1 January 2027. An adult is £3.95, a child is £1.95, and a concession is £2.95. A family ticket is £9.80, for up to five people and no more than two adults. ' },
          { text: 'Visit us', href: 'https://www.storiesoflynn.co.uk/visit-us/' },
          { text: '.' },
        ],
        [
          { text: 'Lynn Museum is on Market Street, PE30 1NL. Norfolk Museums Service says it is open 10am to 5pm, Tuesday to Saturday, and that admission is free from 1 October 2026 to 31 March 2027. The museum covers the social, maritime and industrial history of Lynn and West Norfolk, and it has the Seahenge gallery. ' },
          { text: 'Lynn Museum', href: 'https://www.museums.norfolk.gov.uk/lynn-museum' },
          { text: '.' },
        ],
        [
          { text: 'The Walks is the borough council’s Green Flag park in the middle of town. It is open at all times and there is no charge to go in. The council lists a play area for under-12s, a play area for over-12s, a parkour unit, a multi-use games area, crazy golf, a bandstand and the Red Mount Chapel. Toilets are open 8am to 3pm in winter and 7.30am to 6pm in summer. The café opening varies with the season. ' },
          { text: 'The Walks', href: 'https://www.west-norfolk.gov.uk/info/20067/parks_and_gardens/409/the_walks' },
          { text: '.' },
        ],
        [
          { text: 'Further out, SEA LIFE Hunstanton asks you to book a time. Its ticket page says under-2s go free, and that online adult tickets start from £16, or £22 on the day. Children aged 15 and under need an adult aged 18 or over. Opening hours change, so use the ' },
          { text: 'opening hours page', href: 'https://www.visitsealife.com/hunstanton/plan-your-visit/before-you-visit/opening-hours/' },
          { text: ' before you set out. On 15 December 2026 that page listed 11am to 3pm, last entry 2pm.' },
        ],
        [
          { text: 'Sandringham House and Gardens are closed for 2026. The estate says the Royal Parkland and the courtyard are free to enter all year, and that parking charges apply. The children’s play area in the parkland is open daily from dawn until dusk. Castle Rising, a short drive away, is open Wednesday to Sunday in winter. Oxburgh Hall, near Swaffham, is a National Trust house with a moat: on the day we checked, the hall was open 10.30am to 3pm. Bircham Windmill says it is closed until 25 March 2027.' },
        ],
        holkham,
      ],
      places: [
        {
          name: 'The Walks',
          photo: 'the-walks-kings-lynn',
          text: 'Free to enter, open at all times, with play areas for under-12s and over-12s.',
          href: 'https://www.west-norfolk.gov.uk/info/20067/parks_and_gardens/409/the_walks',
        },
        {
          name: 'Lynn Museum',
          photo: 'lynn-museum',
          text: 'Free from 1 October 2026 to 31 March 2027. Open Tuesday to Saturday, 10am to 5pm.',
          href: 'https://www.museums.norfolk.gov.uk/lynn-museum',
        },
        {
          name: 'Sandringham parkland',
          photo: 'sandringham-house',
          text: 'Free to enter all year. The House and Gardens are closed until 2027. Parking is charged.',
          href: 'https://sandringhamestate.co.uk/visit/ticket-prices-opening-times/',
        },
        {
          name: 'Castle Rising',
          photo: 'castle-rising',
          text: 'Wednesday to Sunday, 10am to 4pm, until 31 March. Under-5s free. Adults £6.',
          href: 'https://www.castlerising.co.uk/visit-us/',
        },
      ],
    },
  ],
  faq: [
    {
      q: 'Which places does this West Norfolk page cover?',
      a: [
        {
          text: 'On this site, West Norfolk is King’s Lynn, Hunstanton, Heacham, Snettisham, Sandringham, Castle Rising, Downham Market, Oxburgh and Bircham. Holme-next-the-Sea and the coast east of it, including Holkham and Wells-next-the-Sea, are on the North Norfolk page.',
        },
      ],
    },
    {
      q: 'What can we do in West Norfolk with kids for free?',
      a: [
        {
          text: 'The Walks in King’s Lynn is free to enter and open at all times. Lynn Museum is free from 1 October 2026 to 31 March 2027. Sandringham’s Royal Parkland and courtyard are free to enter all year, and you pay to park. The children’s play area there is open from dawn until dusk.',
        },
      ],
    },
    {
      q: 'What can we do in West Norfolk with kids when it rains?',
      a: [
        {
          text: 'Stories of Lynn and Lynn Museum are indoors in King’s Lynn. SEA LIFE Hunstanton is indoors too, and it asks you to book a time. Bircham Windmill is closed until 25 March 2027. Castle Rising is a historic building, open Wednesday to Sunday in winter, so check the day before you go.',
        },
      ],
    },
    {
      q: 'Is Hunstanton in North Norfolk?',
      a: [
        {
          text: 'Not on this site. Hunstanton, Heacham, Snettisham and Sandringham are West Norfolk. The split on the coast is Holme-next-the-Sea. Holkham, Wells and the rest of the coast to Happisburgh are North Norfolk.',
        },
      ],
    },
  ],
};

export const greatYarmouth: HubContent = {
  slug: 'great-yarmouth-east-coast',
  title: 'Great Yarmouth & East Coast',
  h1: 'Family days out in Great Yarmouth and on the east coast',
  description:
    'Family days out in Great Yarmouth and along the east coast for ages 0–10, from the seafront and Gorleston to Hemsby, Winterton, Sea Palling and Horsey.',
  intro:
    'Great Yarmouth, Gorleston, Caister-on-Sea, Hemsby, Winterton-on-Sea, Sea Palling and Horsey. Happisburgh, and the coast north of it, is on the North Norfolk page.',
  checked: CHECKED,
  photo: 'great-yarmouth-beach',
  towns: [
    {
      name: 'Great Yarmouth',
      photo: 'great-yarmouth-beach',
      note: 'The beach, the pier, SEA LIFE and Time and Tide.',
      href: `#${GORLESTON_ANCHOR}`,
    },
    {
      name: 'Gorleston',
      photo: 'gorleston-beach',
      note: 'A sandy beach south of the river, and a summer splash pad.',
      href: `#${GORLESTON_ANCHOR}`,
    },
    {
      name: 'Caister-on-Sea',
      photo: 'caister-beach',
      note: 'The beach just north of Great Yarmouth.',
    },
    {
      name: 'Hemsby',
      photo: 'hemsby-beach',
      note: 'A wide beach north of Caister.',
    },
    {
      name: 'Winterton-on-Sea',
      photo: 'winterton-dunes',
      note: 'Dunes on the coast path, south of Horsey.',
    },
    {
      name: 'Sea Palling',
      photo: 'sea-palling-beach',
      note: 'A beach between Happisburgh and Winterton. Happisburgh itself is North Norfolk.',
    },
    {
      name: 'Horsey',
      photo: 'horsey-windpump',
      note: 'Grey seals in winter. Stay off the beach from November to January.',
    },
  ],
  venues: [
    {
      name: 'SEA LIFE Great Yarmouth',
      photo: 'sealife-great-yarmouth-penguins',
      text: 'On the seafront. The aquarium says under-2s go free and to book in advance. Standard tickets were listed from £16 per adult on the day we checked.',
      href: 'https://www.visitsealife.com/great-yarmouth/',
    },
    {
      name: 'Time and Tide',
      photo: 'time-and-tide-museum',
      text: 'Blackfriars Road, Great Yarmouth, NR30 3BX. Open 10am to 4pm Monday to Friday, and 12pm to 4pm Saturday and Sunday. Online tickets from £7.74 for adults and £6.57 for children.',
      href: 'https://www.timeandtide.norfolk.gov.uk/',
    },
    {
      name: 'Pleasure Beach',
      photo: 'yarmouth-pleasure-beach',
      text: 'At the south end of the Golden Mile. Everyone needs a wristband or a Fun Card, and Fun Cards start from £1. Opening dates change through the year, so check the park’s calendar.',
      href: 'https://pleasure-beach.co.uk/',
    },
    {
      name: 'Joyland',
      photo: 'joyland-yarmouth',
      text: 'Marine Parade, NR30 2DL. Closed for the winter after the 2026 season. The park says it plans to reopen in mid to late March 2027, and that in season it generally opens at 11am, weather permitting.',
      href: 'https://www.joyland.org.uk/opening-times',
    },
    {
      name: 'Britannia Pier',
      photo: 'britannia-pier',
      text: 'Marine Parade, NR30 2EH. The pier’s own site says it has stood on the Golden Mile since 1901, with a promenade, rides and a theatre. Check what is on before you go.',
      href: 'https://www.britannia-pier.co.uk/',
    },
    {
      name: 'Gorleston beach',
      photo: 'gorleston-beach',
      text: 'A sandy beach south of the river. Great Yarmouth Borough Council runs a free splash pad here in the summer. It is not a winter facility, so check the council for the next season.',
      href: 'https://www.great-yarmouth.gov.uk/article/4261/Youngsters-keep-cool-by-trying-new-splashpad-at-Gorleston-seafront',
    },
    {
      name: 'Horsey seals',
      photo: 'horsey-windpump',
      text: 'From November to January, Friends of Horsey Seals ask you not to walk on the beach. Use the roped viewing areas on the dunes, and keep dogs on a lead. The photo is Horsey Windpump, which was closed on 14 December 2026.',
      href: 'https://www.friendsofhorseyseals.co.uk/visit/',
    },
  ],
  evergreen: ['Time and Tide', 'SEA LIFE Great Yarmouth', 'Gorleston beach'],
  features: [
    {
      id: GORLESTON_ANCHOR,
      title: 'Great Yarmouth and Gorleston',
      paragraphs: [
        [
          { text: 'Great Yarmouth’s family day out splits in two: the seafront north of the river, and Gorleston beach to the south. On the seafront, SEA LIFE says under-2s go free and that you should book ahead. Its homepage listed standard tickets from £16 per adult on the day we checked. ' },
          { text: 'SEA LIFE Great Yarmouth', href: 'https://www.visitsealife.com/great-yarmouth/' },
          { text: '.' },
        ],
        [
          { text: 'Time and Tide is on Blackfriars Road, NR30 3BX, in a converted herring curing works. Norfolk Museums Service says it is open 10am to 4pm Monday to Friday and 12pm to 4pm at weekends. Booked online, adults are from £7.74 and children from £6.57. ' },
          { text: 'Time and Tide', href: 'https://www.timeandtide.norfolk.gov.uk/' },
          { text: '.' },
        ],
        [
          { text: 'Pleasure Beach is at the south end of the Golden Mile. The park says every person needs a wristband or a Fun Card, and that Fun Cards start from £1. Dates change through the season, so use the site’s calendar. Joyland, on Marine Parade, NR30 2DL, says it is closed for the winter and plans to reopen in mid to late March 2027. Britannia Pier, Marine Parade, NR30 2EH, says it has been on the seafront since 1901, with a promenade, rides and a theatre.' },
        ],
        [
          { text: 'Gorleston has a sandy beach of its own. Great Yarmouth Borough Council opened a splash pad there and describes it as free to use. The council’s 2026 notices treated it as a summer facility, with daily opening in the school holidays and weekends outside them, so do not count on it in winter. ' },
          { text: 'Splash pad', href: 'https://www.great-yarmouth.gov.uk/article/4261/Youngsters-keep-cool-by-trying-new-splashpad-at-Gorleston-seafront' },
          { text: '.' },
        ],
        [
          { text: 'North of the town, the beaches at Caister, Hemsby, Winterton and Sea Palling are the east-coast walk. At Horsey, grey seals pup in winter. Friends of Horsey Seals say that from November to January you should not walk on the beach at all, and that you should use the roped viewing areas on the dunes and keep dogs on a lead. The National Trust’s Horsey Windpump page listed the windpump as closed on 14 December 2026. ' },
          { text: 'Visiting Horsey', href: 'https://www.friendsofhorseyseals.co.uk/visit/' },
          { text: '.' },
        ],
        [
          { text: 'Elizabethan House on South Quay, NR30 2QH, is a National Trust house run by Norfolk Museums Service. The museum’s page says it is closed for the season. Happisburgh, just north of Sea Palling, is on our North Norfolk page, not this one.' },
        ],
        holkham,
      ],
      places: [
        {
          name: 'Time and Tide',
          photo: 'time-and-tide-museum',
          text: 'Open through the week. Weekends are 12pm to 4pm. A rainy-day museum on Blackfriars Road.',
          href: 'https://www.timeandtide.norfolk.gov.uk/',
        },
        {
          name: 'Gorleston beach',
          photo: 'gorleston-beach',
          text: 'Sand south of the river. The splash pad is free and runs in the summer.',
          href: 'https://www.great-yarmouth.gov.uk/article/4261/Youngsters-keep-cool-by-trying-new-splashpad-at-Gorleston-seafront',
        },
        {
          name: 'Horsey',
          photo: 'horsey-windpump',
          text: 'In winter, watch the seals from the dunes. Do not walk on the beach from November to January.',
          href: 'https://www.friendsofhorseyseals.co.uk/visit/',
        },
        {
          name: 'Britannia Pier',
          photo: 'britannia-pier',
          text: 'On the Golden Mile since 1901. Promenade, rides and a theatre. Check what is on.',
          href: 'https://www.britannia-pier.co.uk/',
        },
      ],
    },
  ],
  faq: [
    {
      q: 'Which places does this Great Yarmouth page cover?',
      a: [
        {
          text: 'Great Yarmouth, Gorleston, Caister-on-Sea, Hemsby, Winterton-on-Sea, Sea Palling and Horsey. Happisburgh and the coast north of it are on the North Norfolk page. The Broads villages, including Potter Heigham and Hickling, are on The Norfolk Broads page.',
        },
      ],
    },
    {
      q: 'What can we do in Great Yarmouth with kids when it rains?',
      a: [
        {
          text: 'Time and Tide is open through the winter, including weekend afternoons. SEA LIFE Great Yarmouth is indoors, and the aquarium asks you to book ahead. Joyland and the Pleasure Beach are seasonal, so check their calendars. Elizabethan House is closed for the season.',
        },
      ],
    },
    {
      q: 'Can we see the seals at Horsey with children?',
      a: [
        {
          text: 'Yes, from the dunes. Friends of Horsey Seals say that from November to January you should not walk on the beach, because that is the pupping season. Use the roped viewing areas, keep dogs on a lead, and do not go between a pup and its mother.',
        },
      ],
    },
    {
      q: 'Is the Gorleston splash pad open in winter?',
      a: [
        {
          text: 'No. Great Yarmouth Borough Council runs it as a free summer splash pad. Its 2026 notices put daily opening in the school holidays and weekend opening outside them. Check the council before you go in another season.',
        },
      ],
    },
  ],
};

export const breckland: HubContent = {
  slug: 'breckland',
  title: 'Breckland & Thetford Forest',
  h1: 'Family days out in Breckland and Thetford Forest',
  description:
    'Family days out in Breckland and Thetford Forest for ages 0–10, including High Lodge, Ancient House in Thetford, Melsop Farm Park near Watton, and Gressenhall.',
  intro:
    'Thetford and Thetford Forest, including High Lodge at Brandon, just over the Suffolk border, plus Watton, Swaffham, Dereham, Attleborough and East Harling. Banham Zoo is on the South Norfolk page. Oxburgh Hall is on the West Norfolk page.',
  checked: CHECKED,
  photo: 'high-lodge-thetford-forest',
  towns: [
    {
      name: 'Thetford',
      photo: 'thetford-town-sign',
      note: 'Ancient House museum, and the forest on the edge of town.',
      href: `#${THETFORD_ANCHOR}`,
    },
    {
      name: 'Thetford Forest',
      photo: 'high-lodge-thetford-forest',
      note: 'High Lodge is at Brandon, just over the Suffolk border.',
      href: `#${THETFORD_ANCHOR}`,
    },
    {
      name: 'Watton',
      photo: 'melsop-farm',
      note: 'Melsop Farm Park is at Scoulton, on the B1108 towards Hingham.',
    },
    {
      name: 'Dereham',
      photo: 'dereham-market',
      note: 'The northern end of the Mid-Norfolk Railway. Gressenhall is just outside town.',
    },
    {
      name: 'Swaffham',
      photo: 'swaffham-market',
      note: 'A market town. Oxburgh Hall is a short drive west, on the West Norfolk page.',
    },
    {
      name: 'Attleborough',
      photo: 'attleborough-station',
      note: 'A town on the railway between Norwich and Thetford.',
    },
    {
      name: 'East Harling',
      photo: 'east-harling-sign',
      note: 'A village south of Attleborough.',
    },
  ],
  venues: [
    {
      name: 'High Lodge',
      photo: 'high-lodge-thetford-forest',
      text: 'Thetford Forest, Brandon, IP27 0AF, just over the Suffolk border. Open every day except Christmas Day. Play areas, walks and bike trails. Some play equipment was closed for maintenance on the day we checked. Parking is charged.',
      href: 'https://www.forestryengland.uk/high-lodge',
    },
    {
      name: 'Melsop Farm Park',
      photo: 'melsop-farm',
      text: 'Ellingham Road, Scoulton, near Watton, NR9 4NT, in Breckland. Open 10am to 5pm, seven days. Tickets are bought on arrival. Adults £11, children aged 3 and over £10, age 2 £8, under-2s free. The café does not need a farm ticket.',
      href: 'https://melsopfarmpark.co.uk/plan-your-visit/',
    },
    {
      name: 'Gressenhall Farm and Workhouse',
      photo: 'gressenhall-workhouse',
      text: 'Gressenhall, Dereham, NR20 4DR. Closed for the season. When it is open, the site is 50 acres, with a heritage farm, an adventure playground and the old workhouse.',
      href: 'https://www.museums.norfolk.gov.uk/gressenhall-farm-and-workhouse',
    },
    {
      name: 'Ancient House',
      photo: 'thetford-town-sign',
      text: 'White Hart Street, Thetford, IP24 1AA. Open Tuesday to Saturday, 10am to 4pm. Online tickets from £5.94 for adults and £5.04 for children. The photo is the town sign, not the museum front.',
      href: 'https://www.museums.norfolk.gov.uk/ancient-house',
    },
    {
      name: 'Mid-Norfolk Railway',
      photo: 'mid-norfolk-railway',
      text: 'Dereham is the northern end of the line to Wymondham Abbey station. Trains do not run every day. The 2026 season had finished when our Wymondham guide was checked on 2 December 2026, so use the railway’s own pages for 2027.',
      href: 'https://www.midnorfolkrailway.co.uk/greentimetable',
    },
  ],
  evergreen: ['High Lodge', 'Melsop Farm Park'],
  features: [
    {
      id: THETFORD_ANCHOR,
      title: 'Thetford Forest and the Brecks',
      paragraphs: [
        [
          { text: 'High Lodge is Forestry England’s family site in Thetford Forest, off the B1107 between Brandon and Thetford. The postcode is IP27 0AF. Brandon is just over the Suffolk border, and we count the site with Breckland because that is where families drive for the forest. It is open every day except Christmas Day. From 26 October 2026 to 13 February 2027 the hours are 9am to 4pm, with 9am to 3pm on Christmas Eve and 10am to 4pm on Boxing Day and New Year’s Day. ' },
          { text: 'High Lodge', href: 'https://www.forestryengland.uk/high-lodge' },
          { text: '.' },
        ],
        [
          { text: 'The play areas are the reason to come with children: sand play, pedal and play, wild play and sound play, plus a Gruffalo orienteering pack from the information point. On the day we checked, Forestry England said some play equipment was closed for maintenance, including the treehouse and the giant seesaw, so look at the play page before you promise a particular piece of kit. The Heritage Trail has loops of 1km, 3km and 4.2km on a flat, firm surface, which the site says is more suitable for wheelchairs and buggies. There is baby changing, and the toilets open at 9.30am.' },
        ],
        [
          { text: 'Parking is cashless, by number plate. Up to an hour is £3.50, up to two hours £6.50, and all day £15.50. Leaving before 11am is £5. There is no Blue Badge discount. You can pre-pay a day’s parking for £14.50. Forestry England members and High Lodge members park free, one vehicle per visit.' },
        ],
        [
          { text: 'In Thetford itself, Ancient House Museum is on White Hart Street, IP24 1AA. It is open Tuesday to Saturday, 10am to 4pm. Online, adults are from £5.94 and children from £5.04. ' },
          { text: 'Ancient House', href: 'https://www.museums.norfolk.gov.uk/ancient-house' },
          { text: '.' },
        ],
        [
          { text: 'Melsop Farm Park is at Ellingham Road, Scoulton, NR9 4NT, just off the B1108 halfway between Watton and Hingham. The farm calls itself a Rare Breeds Survival Trust accredited farm park in Breckland. It says it is open 10am to 5pm, seven days a week, and that you buy tickets when you arrive: adults £11, children aged 3 and over £10, a 2-year-old £8, and under-2s free. The café is open from 10am and does not need a farm ticket. Dogs are not allowed, except guide dogs. The park lists indoor adventure play as well as the outdoor play and the animals. ' },
          { text: 'Plan your visit', href: 'https://melsopfarmpark.co.uk/plan-your-visit/' },
          { text: '.' },
        ],
        [
          { text: 'Gressenhall Farm and Workhouse, at Gressenhall, Dereham, NR20 4DR, is closed for the season. Norfolk Museums Service describes 50 acres, a heritage farm, an adventure playground and the workhouse museum. Dereham is also the northern end of the Mid-Norfolk Railway, which runs to Wymondham Abbey station and does not run every day. Our ' },
          { text: 'Wymondham guide', href: '/guides/things-to-do-in-wymondham-with-kids/' },
          { text: ', checked on 2 December 2026, says the 2026 timetabled season had finished. Use the railway’s own pages for 2027 dates. Banham Zoo is on the South Norfolk page, and Oxburgh Hall is on the West Norfolk page.' },
        ],
        holkham,
      ],
      places: [
        {
          name: 'High Lodge',
          photo: 'high-lodge-thetford-forest',
          text: 'Open all year except Christmas Day. Play, short buggy-friendly walks, and paid parking.',
          href: 'https://www.forestryengland.uk/high-lodge',
        },
        {
          name: 'Melsop Farm Park',
          photo: 'melsop-farm',
          text: 'Near Watton, open 10am to 5pm daily. Under-2s free. Indoor play as well as the animals.',
          href: 'https://melsopfarmpark.co.uk/plan-your-visit/',
        },
        {
          name: 'Ancient House',
          photo: 'thetford-town-sign',
          text: 'Thetford’s museum, Tuesday to Saturday, 10am to 4pm. The photo is the town sign.',
          href: 'https://www.museums.norfolk.gov.uk/ancient-house',
        },
        {
          name: 'Gressenhall',
          photo: 'gressenhall-workhouse',
          text: 'Closed for the season. A farm and workhouse museum just outside Dereham when it reopens.',
          href: 'https://www.museums.norfolk.gov.uk/gressenhall-farm-and-workhouse',
        },
      ],
    },
  ],
  faq: [
    {
      q: 'Which places does this Breckland page cover?',
      a: [
        {
          text: 'Thetford, Thetford Forest and High Lodge at Brandon, Watton and Melsop Farm Park at Scoulton, Swaffham, Dereham, Gressenhall, Attleborough and East Harling. Banham Zoo is on the South Norfolk page. Oxburgh Hall is on the West Norfolk page.',
        },
      ],
    },
    {
      q: 'Is High Lodge in Norfolk?',
      a: [
        {
          text: 'High Lodge is at Brandon, IP27 0AF, just over the Suffolk border, off the B1107 between Brandon and Thetford. It is the main family site in Thetford Forest, so it sits on this page, with that note.',
        },
      ],
    },
    {
      q: 'What can we do around Thetford with kids when it rains?',
      a: [
        {
          text: 'Ancient House in Thetford is open Tuesday to Saturday. Melsop Farm Park, near Watton, lists indoor adventure play as well as the outdoor farm, and it says it is open 10am to 5pm every day. High Lodge is a forest site. Forestry England says some play is still worth it in the rain, but it is outdoors, and some equipment was closed for maintenance when we checked.',
        },
      ],
    },
    {
      q: 'Where is Melsop Farm Park?',
      a: [
        {
          text: 'Ellingham Road, Scoulton, NR9 4NT, just off the B1108 halfway between Watton and Hingham. The farm’s own site places it in Breckland, which is why it is on this page and not on the South Norfolk page.',
        },
      ],
    },
  ],
};

export const southNorfolk: HubContent = {
  slug: 'south-norfolk',
  title: 'South Norfolk',
  h1: 'Family days out in South Norfolk',
  description:
    'Family days out in South Norfolk for ages 0–10, including Wymondham, Diss Mere, Banham Zoo and Bressingham, near Diss.',
  intro:
    'Wymondham, Diss, Harleston, Long Stratton, Hethersett and Banham, plus Bressingham beside Diss. Wymondham has its own guide. The Broads villages, including Loddon, are on The Norfolk Broads page.',
  checked: CHECKED,
  photo: 'wymondham-abbey',
  towns: [
    {
      name: 'Wymondham',
      photo: 'wymondham-abbey',
      note: 'Abbey, play parks and the heritage railway. The full guide is here.',
      href: '/guides/things-to-do-in-wymondham-with-kids/',
    },
    {
      name: 'Diss',
      photo: 'diss-mere',
      note: 'The mere and the park in the middle of town.',
      href: `#${WYMONDHAM_ANCHOR}`,
    },
    {
      name: 'Bressingham',
      photo: 'bressingham-steam',
      note: 'Steam museum and gardens, closed until just before Easter 2027.',
    },
    {
      name: 'Banham',
      photo: 'banham-zoo-meerkats',
      note: 'Banham Zoo, open through the winter.',
    },
    {
      name: 'Harleston',
      photo: 'harleston-market',
      note: 'A market town south of Diss.',
    },
  ],
  venues: [
    {
      name: 'Wymondham with kids',
      photo: 'wymondham-abbey',
      text: 'Our own guide to the Abbey, the play parks, the heritage railway and what to do when it rains. Checked 2 December 2026.',
      href: '/guides/things-to-do-in-wymondham-with-kids/',
    },
    {
      name: 'Banham Zoo',
      photo: 'banham-zoo-meerkats',
      text: 'Kenninghall Road, Banham, NR16 2HE. From October to March the zoo is open 10am to 4pm every day. Standard online tickets are £21 for adults and £16 for children. Infants are £2 all year. School-holiday prices are higher.',
      href: 'https://www.banhamzoo.co.uk/opening-hours',
    },
    {
      name: 'Diss Park and Mere',
      photo: 'diss-mere',
      text: 'Diss Town Council looks after the six-acre mere and the park beside it. There is a children’s play area, an enclosed toddler area, a multi-use games area, toilets and picnic benches.',
      href: 'https://www.diss.gov.uk/diss-park-mere',
    },
    {
      name: 'Bressingham Steam and Gardens',
      photo: 'bressingham-steam',
      text: 'At Bressingham, near Diss. The museum says it is closed for 2026 except for its Christmas events, and that it will open again just before Easter 2027. Gardens, locomotives and a Dad’s Army display when the season is on.',
      href: 'https://bressingham.co.uk/',
    },
  ],
  evergreen: ['Banham Zoo', 'Diss Park and Mere', 'Wymondham with kids'],
  features: [
    {
      id: WYMONDHAM_ANCHOR,
      title: 'Wymondham, Diss and Banham',
      paragraphs: [
        [
          { text: 'Wymondham is the town we have already written up in full: the Abbey, the play parks, parking, and the Mid-Norfolk Railway from Wymondham Abbey station. That page was checked on 2 December 2026. Start there if Wymondham is the day out. ' },
          { text: 'Things to do in Wymondham with kids', href: '/guides/things-to-do-in-wymondham-with-kids/' },
          { text: '.' },
        ],
        [
          { text: 'Diss Park and Mere is the six-acre mere in the middle of Diss, with the park beside it. Diss Town Council lists a children’s play area, an enclosed toddler area, a multi-use games area, public toilets, picnic benches and a kiosk in the park pavilion. ' },
          { text: 'Diss Park and Mere', href: 'https://www.diss.gov.uk/diss-park-mere' },
          { text: '.' },
        ],
        [
          { text: 'Banham Zoo is at Kenninghall Road, Banham, NR16 2HE. From October to March it is open 10am to 4pm every day, including weekends and school holidays. From April to September, weekdays are 10am to 4pm and weekends and school holidays are 10am to 5pm. On the ticket page, standard prices are £21 for adults and £16 for children, and peak school-holiday prices are £26 and £20. Infants are £2 all year. Booking online saves money against the gate price. ' },
          { text: 'Opening hours', href: 'https://www.banhamzoo.co.uk/opening-hours' },
          { text: ' · ' },
          { text: 'Tickets', href: 'https://www.banhamzoo.co.uk/book-tickets' },
          { text: '.' },
        ],
        [
          { text: 'Bressingham Steam Museum and Gardens, near Diss, says the museum is closed for 2026 except for its Christmas events, and that it will be open again just before Easter 2027. The site has the gardens, the locomotives and a Dad’s Army display when the season is running. Check the museum before you drive out. ' },
          { text: 'Bressingham', href: 'https://bressingham.co.uk/' },
          { text: '.' },
        ],
        [
          { text: 'Harleston, Long Stratton and Hethersett are the other towns on this page. Harleston is the market town south of Diss. Long Stratton and Hethersett sit between Diss, Wymondham and Norwich. We have not written them up as separate days out. Melsop Farm Park, near Watton, is on the Breckland page.' },
        ],
        holkham,
      ],
      places: [
        {
          name: 'Wymondham guide',
          photo: 'wymondham-abbey',
          text: 'Abbey, play parks, the railway and rainy-day ideas, in one place.',
          href: '/guides/things-to-do-in-wymondham-with-kids/',
        },
        {
          name: 'Banham Zoo',
          photo: 'banham-zoo-meerkats',
          text: 'Open 10am to 4pm every day from October to March. Infants £2.',
          href: 'https://www.banhamzoo.co.uk/opening-hours',
        },
        {
          name: 'Diss Park and Mere',
          photo: 'diss-mere',
          text: 'Play equipment, a fenced toddler area and a mere in the middle of Diss.',
          href: 'https://www.diss.gov.uk/diss-park-mere',
        },
        {
          name: 'Bressingham',
          photo: 'bressingham-steam',
          text: 'Closed until just before Easter 2027, apart from Christmas events.',
          href: 'https://bressingham.co.uk/',
        },
      ],
    },
  ],
  faq: [
    {
      q: 'Which places does this South Norfolk page cover?',
      a: [
        {
          text: 'Wymondham, Diss, Bressingham, Banham, Harleston, Long Stratton and Hethersett. Loddon and the other Broads villages are on The Norfolk Broads page. Melsop Farm Park, near Watton, is on the Breckland page.',
        },
      ],
    },
    {
      q: 'Where is the Wymondham guide?',
      a: [
        {
          text: 'It is a separate page, Things to do in Wymondham with kids, and this hub links to it. The guide has the Abbey, the play parks, parking and the heritage railway. It was checked on 2 December 2026.',
        },
      ],
    },
    {
      q: 'Is Banham Zoo open in winter?',
      a: [
        {
          text: 'Yes. From October to March, Banham Zoo says it is open 10am to 4pm every day, including weekends and school holidays. Standard tickets on its booking page are £21 for adults and £16 for children, and infants are £2 all year.',
        },
      ],
    },
    {
      q: 'What can we do in South Norfolk with kids when it rains?',
      a: [
        {
          text: 'Use the Wymondham guide for the Abbey and the other indoor ideas in that town. Banham Zoo is mostly outdoors. Bressingham is closed until just before Easter 2027, apart from the Christmas events it lists on its own site. Diss Park and Mere is an outdoor park.',
        },
      ],
    },
  ],
};
