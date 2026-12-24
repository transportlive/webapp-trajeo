import type { VehicleKind } from '../../src/models/vehicle.ts';
import { carrierById } from './carriers.ts';
import type { Pattern } from './data.ts';
import { Failure } from './http.ts';

export interface Filter {
  carriers: Set<string> | null;
  kinds: Set<string> | null;
}
export const EVERYTHING: Filter = { carriers: null, kinds: null };

const KINDS = ['train', 'metro', 'tram', 'bus'];
const setOf = (values: string[] | undefined) => (values?.length ? new Set(values) : null);

/** `carriers=` and `kinds=` of the lists. A name that nobody has is a mistake of the caller. */
export function readFilter(params: URLSearchParams, moreKinds: string[] = []): Filter {
  const read = (name: string) => params.get(name)?.split(',').filter(Boolean);
  const [carriers, kinds] = [read('carriers'), read('kinds')];
  if (carriers?.some((id) => !carrierById.has(id)) || kinds?.some((kind) => ![...KINDS, ...moreKinds].includes(kind))) throw new Failure(400, 'bad_request');
  return { carriers: setOf(carriers), kinds: setOf(kinds) };
}

/** From a message or a body. There, an unknown name matches nothing. */
export const filterOf = (body: { carriers?: string[]; kinds?: string[] }): Filter => ({ carriers: setOf(body.carriers), kinds: setOf(body.kinds) });

export const accepts = ({ carriers, kinds }: Filter, item: { carrierId?: string; kind?: VehicleKind }) =>
  (!carriers || carriers.has(item.carrierId ?? '')) && (!kinds || kinds.has(item.kind ?? ''));

export const acceptsPattern = (filter: Filter) => (pattern: Pattern) => accepts(filter, pattern);
