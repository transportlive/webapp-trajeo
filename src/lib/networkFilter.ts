import type { Carrier } from '@/models/carrier';
import type { Route } from '@/models/route';
import type { VehicleKind } from '@/models/vehicle';
import { kindOfRoute } from './network';

/** Carriers and kinds that were picked. An empty list means all of them, so that a new carrier is never left out. */
export interface NetworkFilter {
  carriers: string[];
  kinds: VehicleKind[];
}

export const NO_FILTER: NetworkFilter = { carriers: [], kinds: [] };

export const isFiltered = ({ carriers, kinds }: NetworkFilter) => carriers.length > 0 || kinds.length > 0;

export const sameFilter = (a: NetworkFilter, b: NetworkFilter) => a.carriers.join() === b.carriers.join() && a.kinds.join() === b.kinds.join();

export function passes(filter: NetworkFilter, route: Pick<Route, 'carrierId' | 'kind' | 'type'> | undefined): boolean {
  if (filter.carriers.length && !(route?.carrierId && filter.carriers.includes(route.carrierId))) return false;
  return filter.kinds.length === 0 || (route !== undefined && filter.kinds.includes(kindOfRoute(route)));
}

const ORDER: VehicleKind[] = ['train', 'metro', 'tram', 'bus'];

/** Every kind that these carriers run, in the same order everywhere. */
export function kindsOf(carriers: Pick<Carrier, 'kinds'>[]): VehicleKind[] {
  const found = new Set(carriers.flatMap(({ kinds }) => kinds));
  return [...ORDER.filter((kind) => found.has(kind)), ...[...found].filter((kind) => !ORDER.includes(kind))];
}

/** Forgets what the service no longer has: the server refuses a carrier that it does not know. */
export function usableFilter(filter: NetworkFilter, carriers: Carrier[]): NetworkFilter {
  if (carriers.length === 0) return filter;
  const kinds = kindsOf(carriers);
  return {
    carriers: filter.carriers.filter((id) => carriers.some((carrier) => carrier.id === id)),
    kinds: filter.kinds.filter((kind) => kinds.includes(kind)),
  };
}

/** Adds or removes one choice. All of them picked is the same as none. */
export function toggled<T>(picked: T[], item: T, all: T[]): T[] {
  const next = picked.includes(item) ? picked.filter((other) => other !== item) : [...picked, item];
  return all.every((other) => next.includes(other)) ? [] : all.filter((other) => next.includes(other));
}
