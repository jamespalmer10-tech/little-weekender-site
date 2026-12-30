/**
 * Norfolk place index for client-side location search.
 *
 * Seven hubs, with towns, villages, venues and postcode districts mapped to a
 * hub by alias. Matching is exact or whole-word, so "holt" never collapses
 * into "holkham". The page bundles this module. It is not fetched, and it is
 * never sent to analytics.
 */

export const HUB_SLUGS = [
  'norwich',
  'north-norfolk',
  'broads',
  'great-yarmouth-east-coast',
  'west-norfolk',
  'breckland',
  'south-norfolk',
] as const;

export type HubSlug = (typeof HUB_SLUGS)[number];

export interface Hub {
  slug: HubSlug;
  name: string;
  lat: number;
  lng: number;
}

export const HUBS: readonly Hub[] = [
  { slug: 'norwich', name: 'Norwich', lat: 52.6309, lng: 1.2974 },
  { slug: 'north-norfolk', name: 'North Norfolk', lat: 52.905, lng: 1.088 },
  { slug: 'broads', name: 'The Broads', lat: 52.72, lng: 1.5 },
  { slug: 'great-yarmouth-east-coast', name: 'Great Yarmouth & east coast', lat: 52.608, lng: 1.73 },
  { slug: 'west-norfolk', name: 'West Norfolk', lat: 52.752, lng: 0.395 },
  { slug: 'breckland', name: 'Breckland', lat: 52.55, lng: 0.9 },
  { slug: 'south-norfolk', name: 'South Norfolk', lat: 52.571, lng: 1.116 },
];

export interface PlaceMatch {
  town: string;
  label: string;
  hub: HubSlug;
  lat: number;
  lng: number;
  alias: string;
}

interface AliasEntry extends PlaceMatch {
  /** Town-centre row used when a GPS fix is reduced to a town. */
  primary: boolean;
}

type Row = [town: string, hub: HubSlug, lat: number, lng: number, label: string, aliases: string, primary?: boolean];

const ROWS: readonly Row[] = [
  ['Norwich', 'norwich', 52.6309, 1.2974, 'Norwich', 'norwich|nr1|nr2|nr3|nr4|nr5|nr6|nr7|museum of norwich|bridewell|norwich castle', true],
  ['Costessey', 'norwich', 52.6602, 1.2164, 'Costessey', 'costessey', true],
  ['Taverham', 'norwich', 52.6942, 1.1951, 'Taverham', 'taverham|nr8', true],
  ['Drayton', 'norwich', 52.6764, 1.2248, 'Drayton', 'drayton', true],
  ['Hellesdon', 'norwich', 52.6522, 1.2508, 'Hellesdon', 'hellesdon', true],
  ['Horsham St Faith', 'norwich', 52.6878, 1.2782, 'Horsham St Faith', 'horsham st faith|horsham|st faiths', true],
  ['Sprowston', 'norwich', 52.6556, 1.3214, 'Sprowston', 'sprowston', true],
  ['Thorpe St Andrew', 'norwich', 52.6276, 1.3398, 'Thorpe St Andrew', 'thorpe st andrew', true],
  ['Reepham', 'norwich', 52.7624, 1.1122, 'Reepham', 'reepham|nr10', true],

  ['Holt', 'north-norfolk', 52.9063, 1.0883, 'Holt', 'holt|nr25', true],
  ['Cromer', 'north-norfolk', 52.9312, 1.2987, 'Cromer', 'cromer|nr27', true],
  ['Sheringham', 'north-norfolk', 52.9434, 1.2096, 'Sheringham', 'sheringham|nr26', true],
  ['Wells-next-the-Sea', 'north-norfolk', 52.9547, 0.8486, 'Wells-next-the-Sea', 'wells|wells next the sea|nr23', true],
  ['Holkham', 'north-norfolk', 52.9503, 0.8142, 'Holkham', 'holkham|holkham hall', true],
  ['Fakenham', 'north-norfolk', 52.8296, 0.851, 'Fakenham', 'fakenham|nr21', true],
  ['Fakenham', 'north-norfolk', 52.8226, 0.8869, 'Pensthorpe', 'pensthorpe'],
  ['North Walsham', 'north-norfolk', 52.8213, 1.3878, 'North Walsham', 'north walsham|nr28', true],
  ['Aylsham', 'north-norfolk', 52.795, 1.2557, 'Aylsham', 'aylsham|nr11', true],
  ['Aylsham', 'north-norfolk', 52.8117, 1.2318, 'Blickling', 'blickling|blickling hall|blickling estate'],
  ['Blakeney', 'north-norfolk', 52.9542, 1.0194, 'Blakeney', 'blakeney', true],
  ['Cley next the Sea', 'north-norfolk', 52.9474, 1.0452, 'Cley next the Sea', 'cley|cley next the sea', true],
  ['Stiffkey', 'north-norfolk', 52.9492, 0.9316, 'Stiffkey', 'stiffkey', true],
  ['Burnham Market', 'north-norfolk', 52.9452, 0.7276, 'Burnham Market', 'burnham market|burnham', true],
  ['Walsingham', 'north-norfolk', 52.8934, 0.8736, 'Walsingham', 'walsingham|little walsingham|nr22', true],
  ['Melton Constable', 'north-norfolk', 52.8572, 1.0334, 'Melton Constable', 'melton constable|nr24', true],
  ['Mundesley', 'north-norfolk', 52.8772, 1.4302, 'Mundesley', 'mundesley', true],
  ['Overstrand', 'north-norfolk', 52.9164, 1.3432, 'Overstrand', 'overstrand', true],
  ['West Runton', 'north-norfolk', 52.9372, 1.2456, 'West Runton', 'west runton', true],
  ['Weybourne', 'north-norfolk', 52.943, 1.1412, 'Weybourne', 'weybourne', true],
  ['Brancaster', 'north-norfolk', 52.9632, 0.6408, 'Brancaster', 'brancaster', true],
  ['Happisburgh', 'north-norfolk', 52.8264, 1.5306, 'Happisburgh', 'happisburgh', true],
  ['Thursford', 'north-norfolk', 52.8582, 0.9564, 'Thursford', 'thursford', true],

  ['Wroxham', 'broads', 52.7058, 1.4097, 'Wroxham', 'wroxham|nr12', true],
  ['Hoveton', 'broads', 52.7132, 1.4104, 'Hoveton', 'hoveton|bewilderwood', true],
  ['Horning', 'broads', 52.7042, 1.4638, 'Horning', 'horning', true],
  ['South Walsham', 'broads', 52.6662, 1.4932, 'South Walsham', 'south walsham|fairhaven', true],
  ['Acle', 'broads', 52.6374, 1.5552, 'Acle', 'acle|nr13', true],
  ['Potter Heigham', 'broads', 52.7184, 1.5792, 'Potter Heigham', 'potter heigham', true],
  ['Ludham', 'broads', 52.7102, 1.5354, 'Ludham', 'ludham', true],
  ['Coltishall', 'broads', 52.7282, 1.3662, 'Coltishall', 'coltishall', true],
  ['Ranworth', 'broads', 52.6804, 1.4902, 'Ranworth', 'ranworth', true],
  ['Brundall', 'broads', 52.6234, 1.4352, 'Brundall', 'brundall', true],
  ['Salhouse', 'broads', 52.6752, 1.3984, 'Salhouse', 'salhouse', true],
  ['Stalham', 'broads', 52.7702, 1.5124, 'Stalham', 'stalham', true],
  ['Hickling', 'broads', 52.7552, 1.5704, 'Hickling', 'hickling', true],
  ['Beccles', 'broads', 52.4582, 1.5634, 'Beccles', 'beccles|nr34', true],

  ['Great Yarmouth', 'great-yarmouth-east-coast', 52.6078, 1.731, 'Great Yarmouth', 'great yarmouth|yarmouth|gt yarmouth|nr30|sea life|sea life great yarmouth', true],
  ['Gorleston', 'great-yarmouth-east-coast', 52.5754, 1.7234, 'Gorleston', 'gorleston|gorleston on sea|nr31', true],
  ['Caister-on-Sea', 'great-yarmouth-east-coast', 52.6482, 1.7264, 'Caister-on-Sea', 'caister|caister on sea', true],
  ['Hemsby', 'great-yarmouth-east-coast', 52.6972, 1.6914, 'Hemsby', 'hemsby|nr29', true],
  ['Winterton-on-Sea', 'great-yarmouth-east-coast', 52.7242, 1.6924, 'Winterton-on-Sea', 'winterton|winterton on sea', true],
  ['Hopton', 'great-yarmouth-east-coast', 52.5402, 1.7304, 'Hopton', 'hopton', true],
  ['Lowestoft', 'great-yarmouth-east-coast', 52.4752, 1.7502, 'Lowestoft', 'lowestoft|nr32|nr33', true],

  ["King's Lynn", 'west-norfolk', 52.7517, 0.395, "King's Lynn", 'kings lynn|pe30', true],
  ['Hunstanton', 'west-norfolk', 52.9396, 0.4912, 'Hunstanton', 'hunstanton|pe36', true],
  ['Heacham', 'west-norfolk', 52.9072, 0.4906, 'Heacham', 'heacham|pe31', true],
  ['Dersingham', 'west-norfolk', 52.8456, 0.5022, 'Dersingham', 'dersingham', true],
  ['Sandringham', 'west-norfolk', 52.8298, 0.5142, 'Sandringham', 'sandringham|pe35', true],
  ['Snettisham', 'west-norfolk', 52.8766, 0.5024, 'Snettisham', 'snettisham', true],
  ['Downham Market', 'west-norfolk', 52.6072, 0.3832, 'Downham Market', 'downham market|downham|pe38', true],
  ['Terrington St Clement', 'west-norfolk', 52.7532, 0.2936, 'Terrington St Clement', 'terrington|pe34', true],
  ['Castle Rising', 'west-norfolk', 52.7968, 0.4702, 'Castle Rising', 'castle rising', true],
  ['Marham', 'west-norfolk', 52.6662, 0.5214, 'Marham', 'marham|pe33', true],
  ['Oxburgh', 'west-norfolk', 52.5814, 0.5708, 'Oxburgh', 'oxburgh|oxburgh hall|oxburgh estate|oxborough', true],
  ['Welney', 'west-norfolk', 52.5208, 0.2472, 'Welney', 'welney|wwt welney|welney wetland centre|cb6', true],

  ['Dereham', 'breckland', 52.6812, 0.9402, 'Dereham', 'dereham|east dereham|nr19|nr20', true],
  ['Swaffham', 'breckland', 52.6478, 0.6842, 'Swaffham', 'swaffham|pe37', true],
  ['Thetford', 'breckland', 52.4132, 0.7492, 'Thetford', 'thetford|ip24', true],
  ['Watton', 'breckland', 52.5712, 0.8274, 'Watton', 'watton|ip25', true],
  ['Attleborough', 'breckland', 52.5182, 1.0192, 'Attleborough', 'attleborough|nr17', true],
  ['Banham', 'south-norfolk', 52.4462, 1.0254, 'Banham', 'banham|banham zoo|nr16', true],
  ['Brandon', 'breckland', 52.4488, 0.6735, 'Brandon', 'brandon|high lodge|ip27', true],
  ['Feltwell', 'breckland', 52.4866, 0.5182, 'Feltwell', 'feltwell|ip26', true],
  ['Narborough', 'breckland', 52.6852, 0.5834, 'Narborough', 'narborough|pe32', true],
  ['Shipdham', 'breckland', 52.6292, 0.8894, 'Shipdham', 'shipdham', true],
  ['Mundford', 'breckland', 52.5102, 0.6504, 'Mundford', 'mundford', true],
  ['Gressenhall', 'breckland', 52.6982, 0.9584, 'Gressenhall', 'gressenhall', true],

  ['Wymondham', 'south-norfolk', 52.5708, 1.1155, 'Wymondham', 'wymondham|nr18', true],
  ['Diss', 'south-norfolk', 52.3772, 1.1092, 'Diss', 'diss|ip22', true],
  ['Bressingham', 'south-norfolk', 52.3833, 1.05, 'Bressingham', 'bressingham|bressingham steam|bressingham gardens', true],
  ['Harleston', 'south-norfolk', 52.4022, 1.2984, 'Harleston', 'harleston|ip20', true],
  ['Loddon', 'south-norfolk', 52.5326, 1.4816, 'Loddon', 'loddon|nr14', true],
  ['Long Stratton', 'south-norfolk', 52.4882, 1.2346, 'Long Stratton', 'long stratton|nr15', true],
  ['Hingham', 'south-norfolk', 52.5792, 0.9842, 'Hingham', 'hingham', true],
  ['Hethersett', 'south-norfolk', 52.5962, 1.1834, 'Hethersett', 'hethersett|nr9', true],
  ['Poringland', 'south-norfolk', 52.5674, 1.3496, 'Poringland', 'poringland', true],
  ['Mulbarton', 'south-norfolk', 52.5642, 1.2342, 'Mulbarton', 'mulbarton', true],
  ['Bungay', 'south-norfolk', 52.4562, 1.4382, 'Bungay', 'bungay|nr35', true],
  ['Dickleburgh', 'south-norfolk', 52.3976, 1.2064, 'Dickleburgh', 'dickleburgh|ip21', true],
  ['Eye', 'south-norfolk', 52.3212, 1.1476, 'Eye', 'eye|ip23', true],
];

function pushAlias(list: AliasEntry[], row: Row, alias: string) {
  const [town, hub, lat, lng, label, , primary] = row;
  list.push({
    alias,
    town,
    label,
    hub,
    lat,
    lng,
    primary: primary === true && alias === normalisePlaceQuery(label),
  });
}

export function normalisePlaceQuery(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const ALIASES: readonly AliasEntry[] = ROWS.flatMap((row) => {
  const seen = new Set<string>();
  const list: AliasEntry[] = [];
  for (const part of row[5].split('|')) {
    const alias = normalisePlaceQuery(part);
    if (!alias || seen.has(alias)) continue;
    seen.add(alias);
    pushAlias(list, row, alias);
  }
  return list;
});

const ALIAS_MAP = new Map<string, AliasEntry>();
for (const entry of ALIASES) {
  if (ALIAS_MAP.has(entry.alias)) {
    throw new Error(`Duplicate place alias "${entry.alias}".`);
  }
  ALIAS_MAP.set(entry.alias, entry);
}

const PRIMARY_TOWNS: readonly AliasEntry[] = [];
const primarySeen = new Set<string>();
for (const entry of ALIASES) {
  if (!entry.primary || primarySeen.has(entry.town)) continue;
  primarySeen.add(entry.town);
  PRIMARY_TOWNS.push(entry);
}

function includesPhrase(words: string[], aliasWords: string[]): boolean {
  if (aliasWords.length === 0 || aliasWords.length > words.length) return false;
  for (let i = 0; i <= words.length - aliasWords.length; i += 1) {
    let found = true;
    for (let j = 0; j < aliasWords.length; j += 1) {
      if (words[i + j] !== aliasWords[j]) {
        found = false;
        break;
      }
    }
    if (found) return true;
  }
  return false;
}

export function bestPhraseMatch<T extends { alias: string }>(text: string, entries: readonly T[]): T | null {
  const words = normalisePlaceQuery(text).split(' ').filter(Boolean);
  if (words.length === 0) return null;
  let best: T | null = null;
  let bestScore = -1;
  for (const entry of entries) {
    const aliasWords = entry.alias.split(' ').filter(Boolean);
    if (!includesPhrase(words, aliasWords)) continue;
    const score = aliasWords.length * 1000 + entry.alias.length;
    if (score > bestScore) {
      best = entry;
      bestScore = score;
    }
  }
  return best;
}

export function postcodeDistrict(value: string): string | null {
  const compact = normalisePlaceQuery(value).replace(/ /g, '');
  const full = compact.match(/^(nr|pe|ip)(\d{1,2}[a-z]?)(\d[a-z]{2})$/);
  if (full?.[1] && full[2]) return full[1] + full[2];
  const district = compact.match(/^(nr|pe|ip)\d{1,2}[a-z]?$/);
  return district ? district[0] : null;
}

function editDistanceAtMostOne(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i += 1;
      j += 1;
      continue;
    }
    edits += 1;
    if (edits > 1) return false;
    if (a.length > b.length) i += 1;
    else if (b.length > a.length) j += 1;
    else {
      i += 1;
      j += 1;
    }
  }
  if (i < a.length || j < b.length) edits += 1;
  return edits <= 1;
}

function toMatch(entry: AliasEntry): PlaceMatch {
  return {
    town: entry.town,
    label: entry.label,
    hub: entry.hub,
    lat: entry.lat,
    lng: entry.lng,
    alias: entry.alias,
  };
}

function fuzzyTown(token: string): AliasEntry | null {
  if (token.length < 5) return null;
  let found: AliasEntry | null = null;
  for (const entry of ALIASES) {
    if (entry.alias.includes(' ') || entry.alias.length < 5) continue;
    if (/^(nr|pe|ip)\d/.test(entry.alias)) continue;
    if (!editDistanceAtMostOne(token, entry.alias)) continue;
    if (found && found.town !== entry.town) return null;
    found = entry;
  }
  return found;
}

/** Resolve a typed place, postcode or alias. Whole words only, never a raw substring. */
export function matchTown(query: string): PlaceMatch | null {
  const normalised = normalisePlaceQuery(query);
  if (!normalised) return null;
  const exact = ALIAS_MAP.get(normalised);
  if (exact) return toMatch(exact);
  const district = postcodeDistrict(query);
  if (district) {
    const viaPostcode = ALIAS_MAP.get(district);
    if (viaPostcode) return toMatch(viaPostcode);
  }
  const phrase = bestPhraseMatch(normalised, ALIASES);
  if (phrase) return toMatch(phrase);
  if (!normalised.includes(' ')) {
    const fuzzy = fuzzyTown(normalised);
    if (fuzzy) return toMatch(fuzzy);
  }
  return null;
}

/** Longest whole-word place mentioned in an event or guide address. */
export function locatePlace(parts: string[]): PlaceMatch | null {
  const phrase = bestPhraseMatch(parts.filter(Boolean).join(' '), ALIASES);
  return phrase ? toMatch(phrase) : null;
}

export function nearestTown(origin: { lat: number; lng: number }): PlaceMatch {
  let best = PRIMARY_TOWNS[0];
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const entry of PRIMARY_TOWNS) {
    const distance = distanceMiles(origin, entry);
    if (distance < bestDistance) {
      best = entry;
      bestDistance = distance;
    }
  }
  if (!best) {
    return { town: 'Norwich', label: 'Norwich', hub: 'norwich', lat: 52.6309, lng: 1.2974, alias: 'norwich' };
  }
  return toMatch(best);
}

export function nearestHub(origin: { lat: number; lng: number }): Hub {
  let best: Hub = HUBS[0] ?? { slug: 'norwich', name: 'Norwich', lat: 52.6309, lng: 1.2974 };
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const hub of HUBS) {
    const distance = distanceMiles(origin, hub);
    if (distance < bestDistance) {
      best = hub;
      bestDistance = distance;
    }
  }
  return best;
}

export function hubBySlug(slug: string): Hub | undefined {
  return HUBS.find((hub) => hub.slug === slug);
}

export function hubLabel(slug: string): string {
  return hubBySlug(slug)?.name ?? '';
}

export function distanceMiles(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const radius = 3958.7613;
  const toRad = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * radius * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function suggestPlaces(query: string, limit = 6): PlaceMatch[] {
  const needle = normalisePlaceQuery(query);
  if (needle.length < 2) return [];
  const postcodeQuery = /^(nr|pe|ip)\d{0,2}[a-z]?$/.test(needle.replace(/ /g, ''));
  const scored: { match: PlaceMatch; score: number }[] = [];
  const seen = new Set<string>();
  for (const entry of ALIASES) {
    const isPostcode = /^(nr|pe|ip)\d/.test(entry.alias);
    if (isPostcode && !postcodeQuery) continue;
    const labelKey = normalisePlaceQuery(entry.label);
    if (!entry.alias.startsWith(needle) && !labelKey.startsWith(needle)) continue;
    const key = isPostcode ? entry.alias : entry.label;
    if (seen.has(key)) continue;
    seen.add(key);
    const exact = entry.alias === needle || labelKey === needle;
    scored.push({
      match: toMatch(entry),
      score: (exact ? 0 : 1) * 1000 + entry.label.length,
    });
  }
  scored.sort((a, b) => a.score - b.score || a.match.label.localeCompare(b.match.label, 'en-GB'));
  return scored.slice(0, limit).map((item) => item.match);
}
