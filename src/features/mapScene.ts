import { placeName } from '@/i18n/names';
import { useEffect } from 'react';
import type { Feature, FeatureCollection } from 'geojson';
import type { Bbox, LatLon } from '@/lib/geo';
import { createStore } from '@/lib/store';
import { EMPTY_COLLECTION } from '@/map/types';
import type { MapZone } from '@/map/zone';

/** What the open page adds to the map. One page at a time owns the scene. */
export interface MapScene {
  selectedVehicle: number | null;
  /** Dims the other lines. */
  focusRouteId: string | null;
  /** Hides the other lines and widens the stream to the whole line. */
  onlyRouteId: string | null;
  /** Shows this detour alone. */
  detourId: string | null;
  lines: FeatureCollection;
  /** Null: the stops around the map centre are shown instead. */
  stops: FeatureCollection | null;
  zone: MapZone | null;
}

export const EMPTY_SCENE: MapScene = {
  selectedVehicle: null,
  focusRouteId: null,
  onlyRouteId: null,
  detourId: null,
  lines: EMPTY_COLLECTION,
  stops: null,
  zone: null,
};

export const scene = createStore<MapScene>(EMPTY_SCENE);

/** `next` must be memoised by the caller. */
export function useMapScene(next: Partial<MapScene>) {
  useEffect(() => {
    scene.set({ ...EMPTY_SCENE, ...next });
  }, [next]);
  useEffect(() => () => scene.set(EMPTY_SCENE), []);
}

export type CameraTarget = { bbox: Bbox } | ({ zoom?: number } & LatLon);

let execute: ((target: CameraTarget) => void) | null = null;
let waiting: CameraTarget | null = null;
let moved = false;

/** Moves the map, leaving room for the sheet. Kept until the map is ready. */
export function focusMap(target: CameraTarget) {
  moved = true;
  if (execute) execute(target);
  else waiting = target;
}

/** True once a page chose what the map shows: nothing else may choose for it. */
export const pageOwnsCamera = () => moved || scene.get().selectedVehicle !== null;

export function registerCamera(run: ((target: CameraTarget) => void) | null) {
  execute = run;
  if (run && waiting) {
    const target = waiting;
    waiting = null;
    run(target);
  }
}

export const lineFeature = (
  points: [number, number][],
  properties: { kind: 'route' | 'walk'; color?: string; opacity?: number },
): Feature => ({
  type: 'Feature',
  geometry: { type: 'LineString', coordinates: points },
  properties: { opacity: 1, ...properties },
});

export type StopState = 'plain' | 'selected' | 'followed' | 'end' | 'closed' | 'doubtful';

export const stopFeature = (stop: LatLon & { id: string; name: string }, state: StopState = 'plain'): Feature => ({
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [stop.lon, stop.lat] },
  properties: { id: stop.id, name: placeName(stop.name), state },
});

export const collection = (features: Feature[]): FeatureCollection => ({ type: 'FeatureCollection', features });
