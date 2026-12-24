import type { Route } from '@/models/route';
import type { VehicleKind } from '@/models/vehicle';
import { strings } from '@/i18n';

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
  if (count === 0) return { stop: raw.trim(), locality: null };
  // Some carriers write everything in capitals. Short names may be initials, as "ULB".
  if (count === words.length) return { stop: count > 1 || raw.trim().length > 3 ? titleCase(raw.trim()) : raw.trim(), locality: null };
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
  route?.kind ?? (route?.type === 0 ? 'tram' : route?.type === 1 ? 'metro' : route?.type === 2 ? 'train' : 'bus');

export const kindName = (kind: VehicleKind) => strings.vehicleKind[kind] ?? strings.anyVehicle;
/** Inside a sentence: "ce train", "ce bus". All of them are masculine. */
export const kindNoun = (kind: VehicleKind) => kindName(kind).toLocaleLowerCase('fr-BE');

/** "Train, bus" */
export const kindsText = (kinds: VehicleKind[] | undefined) =>
  (kinds ?? []).map((kind, index) => (index ? kindNoun(kind) : kindName(kind))).join(', ');

/** A train has a track, the others a platform. */
export const platformText = (platform: string | null | undefined, kind: VehicleKind) =>
  platform ? (kind === 'train' ? strings.stop.track : strings.stop.platform)(platform) : null;
