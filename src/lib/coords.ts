import { locatePlace, type PlaceMatch } from '../data/areas.ts';
import { resolveVenue } from '../data/venues.ts';

export interface ResolvedCoords {
  lat: number | null;
  lng: number | null;
  warning: string;
  place: PlaceMatch | null;
}

function round5(value: number): number {
  return Math.round(value * 1e5) / 1e5;
}

export function validCoord(lat: unknown, lng: unknown): { lat: number; lng: number } | null {
  const latitude = typeof lat === 'number' ? lat : typeof lat === 'string' && lat.trim() !== '' ? Number(lat) : Number.NaN;
  const longitude = typeof lng === 'number' ? lng : typeof lng === 'string' && lng.trim() !== '' ? Number(lng) : Number.NaN;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (latitude < 52.15 || latitude > 53.05 || longitude < 0.05 || longitude > 1.85) return null;
  return { lat: round5(latitude), lng: round5(longitude) };
}

function provided(value: unknown): boolean {
  return value !== undefined && value !== null && value !== '';
}

/**
 * Explicit lat/lng win. Otherwise use the venue lookup, then a town or
 * postcode in the place text. Unknown venues are flagged and left unpinned.
 */
export function resolveEventCoords(raw: { lat?: unknown; lng?: unknown }, parts: string[]): ResolvedCoords {
  const texts = parts.map((part) => part.trim()).filter(Boolean);
  const place = locatePlace(texts);
  const hasExplicit = provided(raw.lat) || provided(raw.lng);
  if (hasExplicit) {
    const explicit = validCoord(raw.lat, raw.lng);
    if (explicit) return { ...explicit, warning: '', place };
  }

  const venue = resolveVenue(texts);
  if (venue) {
    const ignored = hasExplicit ? 'lat/lng ignored because they are not a Norfolk point; used the venue lookup.' : '';
    return { lat: venue.lat, lng: venue.lng, warning: ignored, place };
  }

  if (place) {
    const where = texts[0] || place.town;
    return {
      lat: place.lat,
      lng: place.lng,
      warning: `venue is not in the lookup ("${where}"); used ${place.town} coordinates.`,
      place,
    };
  }

  const where = texts.join('; ') || 'unknown place';
  const invalid = hasExplicit ? 'lat/lng ignored because they are not a Norfolk point. ' : '';
  return {
    lat: null,
    lng: null,
    warning: `${invalid}venue is not in the lookup ("${where}").`,
    place: null,
  };
}
