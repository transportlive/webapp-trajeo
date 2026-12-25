import type { Route } from '@/models/route';
import type { VehicleKind } from '@/models/vehicle';
import { strings } from '@/i18n';
import { locale } from '@/i18n/language';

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
export const kindNoun = (kind: VehicleKind) => kindName(kind).toLocaleLowerCase(locale());

/** "Train, bus" */
export const kindsText = (kinds: VehicleKind[] | undefined) =>
  (kinds ?? []).map((kind, index) => (index ? kindNoun(kind) : kindName(kind))).join(', ');

/** A train has a track, the others a platform. */
export const platformText = (platform: string | null | undefined, kind: VehicleKind) =>
  platform ? (kind === 'train' ? strings.stop.track : strings.stop.platform)(platform) : null;
