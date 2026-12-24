import type { Feature } from 'geojson';
import { useMemo, useState } from 'react';
import { api } from '@/api';
import { useResource, useResourceFor } from '@/api/resource';
import { useMapFilter } from '@/features/carriers';
import type { MapScene } from '@/features/mapScene';
import { preferences } from '@/features/preferences';
import type { Bbox } from '@/lib/geo';
import { bboxContains, padBbox } from '@/lib/geo';
import { useStore } from '@/lib/store';
import type { MapView } from '@/map/types';
import type { Detour } from '@/models/detour';
import { detourFeatures } from './overlay';

/** From further away a detour is smaller than its sign. */
const MIN_ZOOM = 9;
const FRESH = { staleMs: 30_000, pollMs: 60_000 };
const NONE: Detour[] = [];
const NO_FEATURES = { lines: [] as Feature[], stops: [] as Feature[] };

/** Only then are stops marked: once a detour is ending, the last vehicles served them again. */
export const isActive = ({ state }: Pick<Detour, 'state'>) => state === 'active';

/** An older server has no such address: pages then say nothing about detours. */
export const useLineDetours = (routeId: string | null | undefined) =>
  useResourceFor(routeId, (id) => `detours/line/${id}`, (id, signal) => api.detours({ routes: [id], source: 'observed' }, signal), FRESH).data?.detours;

export const useStopDetours = (stopId: string) =>
  useResource(`detours/stop/${stopId}`, (signal) => api.detours({ stops: [stopId], source: 'observed' }, signal), FRESH).data?.detours ?? NONE;

/** What these planned trips leave out. */
export function useTripDetours(tripIds: (string | null | undefined)[]): Detour[] {
  const known = tripIds.filter((id): id is string => Boolean(id));
  return useResourceFor(known.length ? known : null, (ids) => `detours/trips/${ids.join()}`, (trips, signal) => api.detours({ trips }, signal), FRESH).data?.detours.filter(isActive) ?? NONE;
}

export const useDetour = (id: string) => useResource(`detour/${id}`, (signal) => api.detour(id, signal), FRESH);

/** Detours to draw: those of the open page, else those around, when the rider wants them. */
export function useDetourOverlay(view: MapView | null, scene: Pick<MapScene, 'detourId' | 'focusRouteId'>, isPast: boolean) {
  const { detourId, focusRouteId } = scene;
  const isWanted = useStore(preferences, (state) => state.showDetours);
  const { carriers } = useMapFilter();
  const [area, setArea] = useState<Bbox | null>(null);
  const isAmbient = isWanted && !isPast && !detourId && !focusRouteId && view !== null && view.zoom >= MIN_ZOOM;
  if (isAmbient && !(area && bboxContains(area, view.bbox))) setArea(padBbox(view.bbox, 0.4));
  const ambient = useResourceFor(
    isAmbient ? area : null,
    (bbox) => `detours/map/${bbox.map((value) => value.toFixed(2)).join()}/${carriers.join()}`,
    (bbox, signal) => api.detours({ bbox, carriers, source: 'observed' }, signal),
    FRESH,
  ).data;
  const line = useLineDetours(isPast ? null : focusRouteId);
  const one = useResourceFor(isPast ? null : detourId, (id) => `detour/${id}`, (id, signal) => api.detour(id, signal), FRESH).data;
  return useMemo(() => {
    if (detourId) return one ? detourFeatures([one]) : NO_FEATURES;
    if (focusRouteId) return line ? detourFeatures(line, focusRouteId) : NO_FEATURES;
    return isAmbient && ambient ? detourFeatures(ambient.detours) : NO_FEATURES;
  }, [detourId, focusRouteId, isAmbient, one, line, ambient]);
}
