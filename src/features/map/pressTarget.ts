import { mapDriver } from '@/features/mapDriver';
import type { MapPress } from '@/map/types';

/** Below this zoom several vehicles always share a spot: zoom in instead of asking. */
const CHOICE_MIN_ZOOM = 11.5;
const MAX_CHOICES = 12;

export type PressTarget = { kind: 'zoom' } | { kind: 'vehicles'; handles: number[] } | { kind: 'vehicle'; handle: number } | { kind: 'stop'; stopId: string } | { kind: 'detour'; id: string } | { kind: 'traffic'; ids: number[] };

/** What a press on the map opens: vehicles before stops, stops before detours, streets last, null on an empty spot. */
export function pressTarget({ vehicles, stopId, detourId, sections }: MapPress, zoom: number): PressTarget | null {
  const known = vehicles.filter((handle) => mapDriver.positionOf(handle));
  if (known.length > 1) return zoom < CHOICE_MIN_ZOOM ? { kind: 'zoom' } : { kind: 'vehicles', handles: known.slice(0, MAX_CHOICES) };
  if (known.length === 1) return { kind: 'vehicle', handle: known[0] };
  if (stopId) return { kind: 'stop', stopId };
  if (detourId) return { kind: 'detour', id: detourId };
  return sections.length ? { kind: 'traffic', ids: sections } : null;
}
