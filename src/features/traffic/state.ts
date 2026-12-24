import type { FeatureCollection } from 'geojson';
import { useEffect, useMemo, useState } from 'react';
import { api } from '@/api';
import { useResourceFor } from '@/api/resource';
import { serverConfig } from '@/features/config';
import { preferences } from '@/features/preferences';
import { useServiceNow } from '@/lib/clock';
import type { Bbox } from '@/lib/geo';
import { createStore, useStore } from '@/lib/store';
import { TRAFFIC_MIN_ZOOM, trafficFeatures } from '@/map/traffic';
import type { MapView } from '@/map/types';
import { EMPTY_COLLECTION } from '@/map/types';
import type { TrafficSection, TrafficView } from '@/models/traffic';

/** The server computes the states once a minute. */
const POLL_MS = 60_000;
/** Older states say nothing about the road any more. */
const MAX_AGE_SECONDS = 600;

export type TrafficStatus = 'off' | 'far' | 'loading' | 'failed' | 'starting' | 'few' | 'known';

/** What the map shows, for the panel and the sheets. Written by the map screen only. */
export const trafficState = createStore<{ status: TrafficStatus; view: TrafficView | null }>({ status: 'off', view: null });

/** The layer is a beta: the server decides whether it exists. */
export const useTrafficOffered = () => useStore(serverConfig, (state) => state.config?.trafficEnabled === true);

/**
 * The area to ask for: whole cells of about half a screen, so that small moves, and riders who look
 * at the same town, ask for the same thing.
 */
export function trafficArea({ bbox: [west, south, east, north], zoom }: Pick<MapView, 'bbox' | 'zoom'>): { bbox: Bbox; zoom: number } {
  const level = Math.floor(zoom);
  const cell = 180 / 2 ** level;
  const [down, up] = [(value: number) => Math.floor(value / cell) * cell, (value: number) => Math.ceil(value / cell) * cell];
  return { bbox: [down(west), down(south), up(east), up(north)], zoom: level };
}

export function trafficStatus({ on, zoom, view, failed, now }: { on: boolean; zoom: number; view: TrafficView | null; failed: boolean; now: number }): TrafficStatus {
  if (!on) return 'off';
  if (zoom < TRAFFIC_MIN_ZOOM) return 'far';
  const isOld = view !== null && view.time !== null && now - view.time > MAX_AGE_SECONDS;
  if (!view || isOld) return failed || isOld ? 'failed' : 'loading';
  if (view.time === null) return 'starting';
  return view.items.length ? 'known' : 'few';
}

/** The lines to draw. Asks nothing while the layer is off. */
export function useTraffic(view: MapView | null, allowed: boolean): FeatureCollection {
  const offered = useTrafficOffered();
  const wanted = useStore(preferences, (state) => state.showTraffic);
  const now = useServiceNow(POLL_MS);
  const on = offered && wanted && allowed && view !== null;
  const zoom = view?.zoom ?? 0;
  const { data, error } = useResourceFor(
    on && zoom >= TRAFFIC_MIN_ZOOM ? trafficArea(view) : null,
    (area) => `traffic/${area.zoom}/${area.bbox.map((value) => value.toFixed(3)).join()}`,
    (area, signal) => api.traffic(area.bbox, area.zoom, signal),
    { staleMs: POLL_MS / 2, pollMs: POLL_MS },
  );
  // The lines stay while those of the next area arrive.
  const [last, setLast] = useState<TrafficView | null>(null);
  if (data && data !== last) setLast(data);
  const known = data ?? last;
  const status = trafficStatus({ on, zoom, view: known, failed: error !== null, now });
  const shown = status === 'known' || status === 'few' || status === 'starting' ? known : null;
  useEffect(() => trafficState.set({ status, view: shown }), [status, shown]);
  return useMemo(() => (shown?.items.length ? trafficFeatures(shown.items) : EMPTY_COLLECTION), [shown]);
}

/** Worst first, then the longest wait. */
export const slowedSections = (items: TrafficSection[]) => items.filter(({ state }) => state !== 'free').sort((a, b) => b.ratio - a.ratio || b.trips - a.trips);

export function knownPercent({ area }: TrafficView): number | null {
  if (area.servedMeters === 0) return null;
  return Math.min(100, Math.round((100 * (area.freeMeters + area.slowMeters + area.jammedMeters)) / area.servedMeters));
}
