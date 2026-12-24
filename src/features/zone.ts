import type { ZoneArea } from '@/models/zone';
import type { LatLon } from '@/lib/geo';
import { createStore } from '@/lib/store';

/** The server counts in circles of whole steps: offering others would make the circle jump. */
export const RADIUS_STEP = 250;
export const MIN_RADIUS = RADIUS_STEP;
export const MAX_RADIUS = 5_000;

/** Circle being drawn. In memory only, and never in a page address: it may surround a home. */
export const zoneDraft = createStore({
  center: null as LatLon | null,
  radiusMeters: 500,
  /** The edge is under the finger: results wait. */
  dragging: false,
  /** Set when the circle comes from a zone kept in the account. */
  savedId: null as string | null,
  /** Changes when someone puts the circle somewhere: the map then goes there. */
  placed: 0,
});

export const snapRadius = (meters: number) => Math.min(MAX_RADIUS, Math.max(MIN_RADIUS, Math.round(meters / RADIUS_STEP) * RADIUS_STEP));

/** Slider position (0 to 1) of a radius. Logarithmic: a step counts for more in a small circle. */
export const radiusToRatio = (meters: number) => Math.log(meters / MIN_RADIUS) / Math.log(MAX_RADIUS / MIN_RADIUS);
export const ratioToRadius = (ratio: number) => snapRadius(MIN_RADIUS * (MAX_RADIUS / MIN_RADIUS) ** Math.max(0, Math.min(1, ratio)));

export const setRadius = (meters: number, dragging = false) => zoneDraft.set({ radiusMeters: snapRadius(meters), dragging });

export const startZone = (center: LatLon | null, radiusMeters = 500, savedId: string | null = null) =>
  zoneDraft.set(({ placed }) => ({ center: center && { lat: center.lat, lon: center.lon }, radiusMeters: snapRadius(radiusMeters), dragging: false, savedId, placed: placed + 1 }));

const circleKey = (center: LatLon, radiusMeters: number) => `${center.lat},${center.lon},${radiusMeters}`;
/** Names the circle on the page, or null while it is being changed. In memory only. */
export const draftKey = ({ center, radiusMeters, dragging }: { center: LatLon | null; radiusMeters: number; dragging: boolean }) =>
  center && !dragging ? circleKey(center, radiusMeters) : null;

/**
 * Replaces the circle by the one the server counted, so that the map, the radius, the film and a
 * saved zone all speak of the same place. Gives the key of that circle, or null when nothing has to
 * change: the answer is for the same circle, or the rider has moved it since the question.
 */
export function adoptZone({ center, radiusMeters }: ZoneArea, askedKey: string): string | null {
  const key = circleKey(center, radiusMeters);
  if (draftKey(zoneDraft.get()) !== askedKey || key === askedKey) return null;
  zoneDraft.set({ center, radiusMeters });
  return key;
}

/** Moment the film opens at, and the limits of the history. */
export const filmStart = createStore({ at: 0, min: 0, max: 0 });
