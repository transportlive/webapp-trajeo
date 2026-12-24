/** A small network that runs around the clock: every trip is a pure function of time. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { BusBody, NextStop, Route, Stop, Vehicle } from '../../src/api/types.ts';
import type { ShapePath } from '../../src/lib/geo.ts';
import { bearingDegrees, buildPath, decodePolyline, pointAlongPath, projectOnPath } from '../../src/lib/geo.ts';

interface Fixture {
  source: string;
  version: string;
  routes: [string, string, string, string | null, string | null, number][];
  patterns: { route: string; dir: number; headsign: string; shape: string; stops: [string, number][] }[];
  stops: Record<string, [string, number, number, 0 | 1 | 2]>;
}

export const fixture = JSON.parse(readFileSync(new URL('./fixture.json', import.meta.url), 'utf8')) as Fixture;

export interface Pattern {
  index: number;
  routeId: string;
  dir: number;
  headsign: string;
  shape: string;
  path: ShapePath;
  stops: { id: string; offset: number; along: number }[];
  duration: number;
}

export interface Trip {
  handle: number;
  tripId: string;
  pattern: Pattern;
  start: number;
  cancelled: boolean;
}

export const REFRESH_SECONDS = 15;
const HEADWAY = 900;

export const routes: Route[] = fixture.routes.map(([id, shortName, longName, color, textColor, type], index) => ({
  index,
  id,
  shortName,
  longName,
  color,
  textColor,
  type,
  kind: type === 0 ? 'tram' : type === 1 ? 'metro' : 'bus',
}));
export const routeById = new Map(routes.map((route) => [route.id, route]));

const toStop = (id: string): Stop => {
  const [name, lat, lon, wheelchair] = fixture.stops[id];
  return { id, name, lat, lon, kind: 'stop', parentId: `s-${id}`, wheelchair, platform: null };
};
/** The reduced data has no stations: each stop gets one, as the search returns stations. */
const toStation = (id: string): Stop => ({ ...toStop(id), id: `s-${id}`, kind: 'station', parentId: null });
export const platforms = new Map(Object.keys(fixture.stops).map((id) => [id, toStop(id)]));
export const stations = new Map(Object.keys(fixture.stops).map((id) => [`s-${id}`, toStation(id)]));
export const platformIdsOf = (id: string) => (platforms.has(id) ? [id] : stations.has(id) ? [id.slice(2)] : []);

export const patterns: Pattern[] = fixture.patterns.map((pattern, index) => {
  const path = buildPath(decodePolyline(pattern.shape));
  let last = 0;
  const stops = pattern.stops.map(([id, offset]) => {
    const [, lat, lon] = fixture.stops[id];
    last = Math.max(last, projectOnPath(path, lat, lon).along);
    return { id, offset, along: last };
  });
  return { index, routeId: pattern.route, dir: pattern.dir, headsign: pattern.headsign, shape: pattern.shape, path, stops, duration: stops[stops.length - 1].offset };
});

const hash = (text: string) => createHash('sha256').update(text).digest().readUInt32LE(0);

function tripOf(pattern: Pattern, slot: number): Trip {
  const start = slot * HEADWAY + (hash(`offset ${pattern.index}`) % HEADWAY);
  const tripId = `mock-${pattern.index}-${slot}`;
  return { handle: hash(tripId), tripId, pattern, start, cancelled: hash(`cancel ${tripId}`) % 40 === 0 };
}

/** Trips whose schedule crosses the period, with room for late ones. */
export function tripsBetween(pattern: Pattern, from: number, to: number): Trip[] {
  const trips: Trip[] = [];
  const first = Math.floor((from - pattern.duration - 2 * HEADWAY) / HEADWAY);
  for (let slot = first; slot * HEADWAY <= to; slot++) trips.push(tripOf(pattern, slot));
  return trips;
}

/** Grows and shrinks along the way; one trip in fifteen has no known delay. */
export function delayOf(trip: Trip, now: number): number | null {
  const seed = hash(`delay ${trip.tripId}`);
  if (seed % 15 === 0) return null;
  const top = [30, 40, 60, 90, 120, 200, 420, 800, -90, -150][seed % 10];
  const progress = Math.max(0, Math.min(1, (now - trip.start) / trip.pattern.duration));
  return Math.round(top * (0.4 + 0.6 * Math.sin(progress * Math.PI)));
}

function alongAt({ stops }: Pattern, elapsed: number): { along: number; atStop: boolean } {
  let i = 1;
  while (i < stops.length - 1 && stops[i].offset <= elapsed) i++;
  const [a, b] = [stops[i - 1], stops[i]];
  const dwell = 12;
  const ratio = Math.max(0, Math.min(1, (elapsed - a.offset - dwell) / Math.max(1, b.offset - a.offset - dwell)));
  return { along: a.along + (b.along - a.along) * ratio, atStop: ratio === 0 };
}

/** One bus in three has no known body, as in the real network before any report. */
export const bodyOf = (trip: Trip): BusBody =>
  routeById.get(trip.pattern.routeId)!.kind !== 'bus' ? 'unknown' : (['unknown', 'standard', 'articulated', 'unknown', 'standard', 'midi'] as const)[trip.handle % 6];

export function vehicleOf(trip: Trip, now: number): (Vehicle & { routeIndex: number; body: BusBody }) | null {
  if (trip.cancelled) return null;
  const delay = delayOf(trip, now);
  // One bus in forty stops talking for a while, to exercise stale positions.
  const silent = hash(`silent ${trip.tripId}`) % 40 === 0;
  const feedTime = Math.floor(now / REFRESH_SECONDS) * REFRESH_SECONDS;
  const positionTime = silent ? Math.floor(now / 480) * 480 : feedTime - (trip.handle % 12);
  const elapsed = positionTime - trip.start - (delay ?? 0);
  const { pattern } = trip;
  if (elapsed < 0 || elapsed > pattern.duration) return null;
  const { along, atStop } = alongAt(pattern, elapsed);
  const here = pointAlongPath(pattern.path, along);
  const ahead = pointAlongPath(pattern.path, along + 30);
  const route = routeById.get(pattern.routeId)!;
  return {
    handle: trip.handle,
    routeId: route.id,
    routeIndex: route.index,
    tripId: trip.tripId,
    headsign: pattern.headsign,
    ...here,
    bearing: Math.floor(bearingDegrees(here, ahead) / 2) * 2,
    speedKmh: atStop ? 0 : 20 + (trip.handle % 30),
    delay,
    crowding: 0,
    atStop,
    stale: now - positionTime > 180,
    positionTime,
    body: bodyOf(trip),
  };
}

export function tripsAt(now: number): Trip[] {
  return patterns.flatMap((pattern) => tripsBetween(pattern, now, now));
}

export function nextStopsOf(trip: Trip, now: number): NextStop[] {
  const delay = delayOf(trip, now);
  return trip.pattern.stops.flatMap((stop, sequence) => {
    const scheduled = trip.start + stop.offset;
    if (scheduled + (delay ?? 0) < now) return [];
    const { name, lat, lon } = platforms.get(stop.id)!;
    return [{ stopId: stop.id, name, sequence, scheduled, expected: delay === null ? null : scheduled + delay, skipped: hash(`skip ${trip.tripId} ${stop.id}`) % 300 === 0, lat, lon }];
  });
}
