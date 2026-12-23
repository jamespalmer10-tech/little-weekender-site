/**
 * Recurring Norfolk venues. Week files can store lat/lng themselves.
 * The importer uses this list when an events.json row omits them.
 */

import { bestPhraseMatch, normalisePlaceQuery } from './areas.ts';

export interface Venue {
  id: string;
  name: string;
  town: string;
  lat: number;
  lng: number;
  aliases: readonly string[];
}

export const VENUES: readonly Venue[] = [
  {
    id: 'blickling-hall',
    name: 'Blickling Hall',
    town: 'Aylsham',
    lat: 52.8117,
    lng: 1.2318,
    aliases: ['blickling hall', 'blickling estate', 'blickling'],
  },
  {
    id: 'high-lodge',
    name: 'High Lodge',
    town: 'Brandon',
    lat: 52.4488,
    lng: 0.6735,
    aliases: ['high lodge', 'thetford forest'],
  },
  {
    id: 'banham-zoo',
    name: 'Banham Zoo',
    town: 'Banham',
    lat: 52.4462,
    lng: 1.0254,
    aliases: ['banham zoo', 'banham'],
  },
  {
    id: 'holkham-hall',
    name: 'Holkham Hall',
    town: 'Holkham',
    lat: 52.9503,
    lng: 0.8142,
    aliases: ['holkham hall', 'stables courtyard', 'holkham'],
  },
  {
    id: 'pensthorpe',
    name: 'Pensthorpe',
    town: 'Fakenham',
    lat: 52.8226,
    lng: 0.8869,
    aliases: ['pensthorpe'],
  },
  {
    id: 'museum-of-norwich',
    name: 'Museum of Norwich',
    town: 'Norwich',
    lat: 52.6307,
    lng: 1.2944,
    aliases: ['museum of norwich', 'bridewell alley', 'bridewell'],
  },
  {
    id: 'norwich-castle',
    name: 'Norwich Castle',
    town: 'Norwich',
    lat: 52.6286,
    lng: 1.2966,
    aliases: ['norwich castle'],
  },
  {
    id: 'sandringham',
    name: 'Sandringham Estate',
    town: 'Sandringham',
    lat: 52.8298,
    lng: 0.5142,
    aliases: ['sandringham estate', 'sandringham'],
  },
  {
    id: 'sealife-great-yarmouth',
    name: 'SEA LIFE Great Yarmouth',
    town: 'Great Yarmouth',
    lat: 52.6076,
    lng: 1.7372,
    aliases: ['sea life great yarmouth', 'sealife great yarmouth', 'marine parade'],
  },
  {
    id: 'time-and-tide',
    name: 'Time and Tide Museum',
    town: 'Great Yarmouth',
    lat: 52.6017,
    lng: 1.7313,
    aliases: ['time and tide museum', 'time and tide', 'blackfriars road'],
  },
  {
    id: 'hippodrome-circus',
    name: 'Hippodrome Circus',
    town: 'Great Yarmouth',
    lat: 52.6029,
    lng: 1.7353,
    aliases: ['hippodrome circus', 'yarmouth hippodrome', 'hippodrome'],
  },
  {
    id: 'norwich-puppet-theatre',
    name: 'Norwich Puppet Theatre',
    town: 'Norwich',
    lat: 52.6360,
    lng: 1.3003,
    aliases: ['norwich puppet theatre', 'puppet theatre'],
  },
  {
    id: 'sheringham',
    name: 'Sheringham town centre',
    town: 'Sheringham',
    lat: 52.9434,
    lng: 1.2096,
    aliases: ['sheringham'],
  },
  {
    id: 'fairhaven',
    name: 'Fairhaven Woodland and Water Garden',
    town: 'South Walsham',
    lat: 52.6622,
    lng: 1.4935,
    aliases: ['fairhaven'],
  },
  {
    id: 'hunstanton',
    name: 'Hunstanton town centre',
    town: 'Hunstanton',
    lat: 52.9396,
    lng: 0.4912,
    aliases: ['hunstanton'],
  },
  {
    id: 'thursford',
    name: 'Thursford',
    town: 'Thursford',
    lat: 52.8582,
    lng: 0.9564,
    aliases: ['thursford'],
  },
  {
    id: 'bewilderwood',
    name: 'BeWILDerwood',
    town: 'Hoveton',
    lat: 52.7142,
    lng: 1.4092,
    aliases: ['bewilderwood'],
  },
  {
    id: 'roarr',
    name: 'ROARR!',
    town: 'Lenwade',
    lat: 52.7224,
    lng: 1.1286,
    aliases: ['roarr'],
  },
  {
    id: 'gressenhall',
    name: 'Gressenhall Farm and Workhouse',
    town: 'Gressenhall',
    lat: 52.6982,
    lng: 0.9584,
    aliases: ['gressenhall'],
  },
  {
    id: 'the-garage',
    name: 'The Garage',
    town: 'Norwich',
    lat: 52.6282,
    lng: 1.2887,
    aliases: ['the garage'],
  },
  {
    id: 'uea-sportspark',
    name: 'UEA Sportspark',
    town: 'Norwich',
    lat: 52.6245,
    lng: 1.2409,
    aliases: ['uea sportspark', 'sportspark'],
  },
  {
    id: 'lynn-museum',
    name: 'Lynn Museum',
    town: "King's Lynn",
    lat: 52.7539,
    lng: 0.3991,
    aliases: ['lynn museum'],
  },
  {
    id: 'chapelfield-gardens',
    name: 'Chapelfield Gardens',
    town: 'Norwich',
    lat: 52.6274,
    lng: 1.2876,
    aliases: ['chapelfield gardens', 'christkindl'],
  },
  {
    id: 'kings-lynn-corn-exchange',
    name: "King's Lynn Corn Exchange",
    town: "King's Lynn",
    lat: 52.7564,
    lng: 0.3934,
    aliases: ['kings lynn corn exchange', 'corn exchange'],
  },
  {
    id: 'norwich-playhouse',
    name: 'Norwich Playhouse',
    town: 'Norwich',
    lat: 52.6321,
    lng: 1.2942,
    aliases: ['norwich playhouse', 'norwich theatre playhouse'],
  },
  {
    id: 'eaton-park',
    name: 'Eaton Park Miniature Railway',
    town: 'Norwich',
    lat: 52.6202,
    lng: 1.2611,
    aliases: ['eaton park miniature railway', 'eaton park', 'tunnel of lights'],
  },
  {
    id: 'norwich-aviation-museum',
    name: 'City of Norwich Aviation Museum',
    town: 'Horsham St Faith',
    lat: 52.6806,
    lng: 1.2733,
    aliases: ['city of norwich aviation museum', 'norwich aviation museum', 'aviation museum'],
  },
  {
    id: 'wells-quay',
    name: 'Wells Quay',
    town: 'Wells-next-the-Sea',
    lat: 52.9572,
    lng: 0.8517,
    aliases: ['wells christmas tide', 'wells quay'],
  },
  {
    id: 'bressingham-steam',
    name: 'Bressingham Steam Museum',
    town: 'Bressingham',
    lat: 52.3833,
    lng: 1.05,
    aliases: ['bressingham steam museum', 'bressingham steam'],
  },
];

const VENUE_ALIASES = VENUES.flatMap((venue) =>
  venue.aliases.map((alias) => ({ alias: normalisePlaceQuery(alias), venue })),
);

export function resolveVenue(parts: string[]): Venue | null {
  const hit = bestPhraseMatch(parts.filter(Boolean).join(' '), VENUE_ALIASES);
  return hit?.venue ?? null;
}
