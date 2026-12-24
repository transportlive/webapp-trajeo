/** Every trip is a pure function of time, around the clock. */
import type { BusBody, NextStop, Vehicle } from '../../src/models/vehicle.ts';
import { bearingDegrees, pointAlongPath } from '../../src/lib/geo.ts';
import { SILENT, carrierById } from './carriers.ts';
import type { Pattern } from './data.ts';
import { patterns, platforms, routeById } from './data.ts';
import { hash } from './http.ts';

export interface Trip {
  handle: number;
  tripId: string;
  pattern: Pattern;
  start: number;
  cancelled: boolean;
}

export const REFRESH_SECONDS = 15;

function tripOf(pattern: Pattern, slot: number): Trip {
  const start = slot * pattern.headway + (hash(`offset ${pattern.index}`) % pattern.headway);
  const tripId = `mock-${pattern.index}-${slot}`;
  return { handle: hash(tripId), tripId, pattern, start, cancelled: hash(`cancel ${tripId}`) % 40 === 0 };
}

/** Trips whose schedule crosses the period, with room for late ones. */
export function tripsBetween(pattern: Pattern, from: number, to: number): Trip[] {
  const trips: Trip[] = [];
  const first = Math.floor((from - pattern.duration - 1800) / pattern.headway);
  for (let slot = first; slot * pattern.headway <= to; slot++) trips.push(tripOf(pattern, slot));
  return trips;
}

export const isEstimated = ({ carrierId }: Pattern) => carrierById.get(carrierId)!.capabilities.positions === 'estimated';
export const hasTrips = ({ carrierId }: Pattern) => carrierById.get(carrierId)!.capabilities.delays;

/** Grows and shrinks along the way; one trip in fifteen has no known delay. */
export function delayOf(trip: Trip, now: number): number | null {
  if (!carrierById.get(trip.pattern.carrierId)!.capabilities.delays) return null;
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
  trip.pattern.kind !== 'bus' || !carrierById.get(trip.pattern.carrierId)!.capabilities.body ? 'unknown' : (['unknown', 'standard', 'articulated', 'unknown', 'standard', 'midi'] as const)[trip.handle % 6];

export function vehicleOf(trip: Trip, now: number): (Vehicle & { routeIndex: number; body: BusBody; estimated: boolean }) | null {
  const { pattern } = trip;
  if (trip.cancelled || pattern.carrierId === SILENT) return null;
  const estimated = isEstimated(pattern);
  const delay = delayOf(trip, now);
  // One measured vehicle in forty stops talking for a while, to exercise stale positions.
  const silent = !estimated && hash(`silent ${trip.tripId}`) % 40 === 0;
  const feedTime = Math.floor(now / REFRESH_SECONDS) * REFRESH_SECONDS;
  const positionTime = silent ? Math.floor(now / 480) * 480 : estimated ? feedTime : feedTime - (trip.handle % 12);
  const elapsed = positionTime - trip.start - (delay ?? 0);
  if (elapsed < 0 || elapsed > pattern.duration) return null;
  const { along, atStop } = alongAt(pattern, elapsed);
  const here = pointAlongPath(pattern.path, along);
  const ahead = pointAlongPath(pattern.path, along + 30);
  const route = routeById.get(pattern.routeId)!;
  return {
    handle: trip.handle,
    routeId: route.id,
    carrierId: pattern.carrierId,
    kind: pattern.kind,
    estimated,
    routeIndex: route.index,
    // One company tells neither the trip nor its delay.
    tripId: hasTrips(pattern) ? trip.tripId : null,
    headsign: pattern.headsign,
    ...here,
    bearing: Math.floor(bearingDegrees(here, ahead) / 2) * 2,
    speedKmh: estimated ? null : atStop ? 0 : 20 + (trip.handle % 30),
    delay,
    crowding: 0,
    atStop: atStop && !estimated,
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
