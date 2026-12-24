import type { Route, VehicleKind } from '@/api/types';

/** Letter at the start of a route id. Deduced from the routes, to be confirmed by the operator. */
const ZONES: Record<string, string> = {
  B: 'Brabant wallon',
  C: 'Charleroi',
  H: 'Hainaut',
  L: 'Liège-Verviers',
  N: 'Namur',
  X: 'Luxembourg',
};

export const ZONE_LETTERS = Object.keys(ZONES);

export function zoneOf(routeId: string): string | null {
  return ZONES[routeId.charAt(0)] ?? null;
}

export interface StopName {
  stop: string;
  locality: string | null;
}

const isUpperWord = (word: string) => /\p{Lu}/u.test(word) && !/\p{Ll}/u.test(word);

const capitalize = (text: string) => text.charAt(0).toLocaleUpperCase('fr-BE') + text.slice(1);

const titleCase = (text: string) =>
  text
    .toLocaleLowerCase('fr-BE')
    .replace(/(^|[\s'’(-])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toLocaleUpperCase('fr-BE'))
    .replace(/(?<=[\s-])(De|Du|Des|La|Le|Les|Sur|Sous|Lez|Et|En|Au|Aux)(?=[\s-])/g, (word) => word.toLowerCase())
    .replace(/(?<=[\s-])([DL])(?=['’])/g, (letter) => letter.toLowerCase());

/**
 * Splits "POULSEUR Eglise" into stop and locality. The capitals are lowered so
 * that screen readers do not spell them. The spelling of the source is kept.
 */
export function formatStopName(raw: string): StopName {
  // A few hubs are written the other way: "Liège, place St-Lambert".
  const comma = /^([^,]+),\s*(\S.*)$/.exec(raw.trim());
  if (comma) return { stop: capitalize(comma[2]), locality: isUpperWord(comma[1]) ? titleCase(comma[1]) : comma[1] };
  const words = raw.trim().split(/\s+/);
  let count = 0;
  while (count < words.length && isUpperWord(words[count])) count++;
  if (count === 0 || count === words.length) return { stop: raw.trim(), locality: null };
  // "LIEGE A Dieu" style names: a single capital letter belongs to the stop.
  while (count > 1 && /^\p{Lu}$/u.test(words[count - 1])) count--;
  const stop = words.slice(count).join(' ');
  return { stop: capitalize(stop), locality: titleCase(words.slice(0, count).join(' ')) };
}

/** One-line form for destinations: "Sart-Tilman, Liège". */
export function formatHeadsign(raw: string): string {
  const { stop, locality } = formatStopName(raw);
  return locality ? `${locality} ${stop}` : stop;
}

export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9/]+/g, ' ')
    .trim();
}

/** Vehicle handle of a page address. Null for anything the server could never have given. */
export function parseHandle(text: string | undefined): number | null {
  if (!text || !/^\d{1,10}$/.test(text)) return null;
  const handle = Number(text);
  return handle <= 0xffffffff ? handle : null;
}

/** An older server does not send `kind`: the GTFS type says the same. */
export const kindOfRoute = (route: Pick<Route, 'kind' | 'type'> | undefined): VehicleKind =>
  route?.kind ?? (route?.type === 0 ? 'tram' : route?.type === 1 ? 'metro' : 'bus');
