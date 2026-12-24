import type { GeoPlace } from '../../src/models/place.ts';
import { distanceMeters } from '../../src/lib/geo.ts';
import type { Answer, Call } from './http.ts';
import { Failure, fold, hash, jsonOf } from './http.ts';
import { stations } from './data.ts';

const STREETS = ['Rue de Fer', 'Rue de la Station', 'Place d’Armes', 'Rue Neuve', 'Avenue Reine Astrid', 'Rue du Moulin', 'Chaussée de Louvain', 'Rue de l’Église'];
const localityOf = (stopName: string) => /^((?:[\p{Lu}'’-]+\s)+)/u.exec(`${stopName} `)?.[1].trim();

interface Street extends GeoPlace {
  search: string;
}
const streets: Street[] = [];
const places: Street[] = [];
for (const stop of stations.values()) {
  const upper = localityOf(stop.name);
  if (!upper || places.some((place) => fold(place.municipality!) === fold(upper))) continue;
  const municipality = upper.toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toUpperCase());
  const postalCode = String(1300 + (hash(upper) % 6500));
  places.push({ kind: 'place', label: `${postalCode} ${municipality}`, municipality, postalCode, lat: stop.lat, lon: stop.lon, stopId: null, search: fold(`${municipality} ${postalCode}`) });
  STREETS.forEach((street, i) => {
    const angle = (i / STREETS.length) * 2 * Math.PI;
    streets.push({
      kind: 'street',
      label: `${street}, ${postalCode} ${municipality}`,
      municipality,
      postalCode,
      lat: stop.lat + 0.003 * Math.sin(angle),
      lon: stop.lon + 0.005 * Math.cos(angle),
      stopId: null,
      search: fold(`${street} ${postalCode} ${municipality}`).replace(/[’']/g, ' '),
    });
  });
}
/** "Rue de Fer, 5000 Namur" with a house number. */
const numbered = ({ label }: Street, number: string) => label.replace(', ', ` ${number}, `);
const publicPlace = ({ search: _search, ...place }: Street): GeoPlace => place;

export const isPoint = (value: any): value is { lat: number; lon: number } => typeof value?.lat === 'number' && typeof value?.lon === 'number';

export function geocode(body: any): { items: GeoPlace[] } {
  if (typeof body.query !== 'string' || body.query.length > 200) throw new Failure(400, 'bad_request');
  const words = fold(body.query).replace(/[’',]/g, ' ').split(/\s+/).filter(Boolean);
  if (words.includes('panne')) throw new Failure(503, 'unavailable');
  if (words.join('').length < 2) return { items: [] };
  const number = words.find((word) => /^\d{1,3}[a-z]?$/.test(word));
  // The highest numbers are missing from the register.
  const known = number !== undefined && Number.parseInt(number, 10) < 900;
  const wanted = words.filter((word) => word !== number);
  if (wanted.length === 0) return { items: [] };
  const matches = (text: string) => wanted.every((word) => ` ${text}`.includes(` ${word}`));
  const near = isPoint(body.near) ? body.near : null;
  const distance = (place: { lat: number; lon: number }) => (near ? distanceMeters(near.lat, near.lon, place.lat, place.lon) : 0);
  const stops = [...stations.values()]
    .filter((stop) => matches(fold(stop.name)))
    .map((stop): GeoPlace => ({ kind: 'stop', label: stop.name, municipality: null, postalCode: null, lat: stop.lat, lon: stop.lon, stopId: stop.id }));
  const found = [
    ...places.filter((place) => matches(place.search)).map(publicPlace),
    ...streets.filter((street) => matches(street.search)).map((street): GeoPlace =>
      known ? { ...publicPlace(street), kind: 'address', label: numbered(street, number), lat: street.lat + Number.parseInt(number, 10) * 1e-5 } : publicPlace(street),
    ),
  ].sort((a, b) => distance(a) - distance(b));
  return { items: [...found, ...stops.slice(0, 3)].slice(0, Math.min(20, body.limit ?? 8)) };
}

export function reverseGeocode(body: any): { item: GeoPlace | null } {
  if (!isPoint(body)) throw new Failure(400, 'bad_request');
  let best: Street | null = null;
  let distance = 3_000;
  for (const street of streets) {
    const away = distanceMeters(body.lat, body.lon, street.lat, street.lon);
    if (away < distance) [best, distance] = [street, away];
  }
  if (!best) return { item: null };
  return { item: { ...publicPlace(best), kind: 'address', label: numbered(best, String(1 + (Math.round(distance / 10) % 90))), lat: body.lat, lon: body.lon } };
}

export async function addressRoutes(call: Call): Promise<Answer | undefined> {
  const { request, key } = call;
  if (key === 'POST /v1/geocode') return { json: geocode(await jsonOf(request)) };
  if (key === 'POST /v1/geocode/reverse') return { json: reverseGeocode(await jsonOf(request)) };
  return undefined;
}
