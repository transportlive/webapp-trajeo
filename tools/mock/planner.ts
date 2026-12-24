import type { Itinerary, PlanLeg } from '../../src/models/itinerary.ts';
import type { Stop } from '../../src/models/stop.ts';
import { distanceMeters } from '../../src/lib/geo.ts';
import { now } from './settings.ts';
import type { Pattern } from './data.ts';
import { patterns, platforms } from './data.ts';
import type { Filter } from './filter.ts';
import { EVERYTHING, acceptsPattern } from './filter.ts';
import type { Trip } from './simulation.ts';
import { delayOf, tripsBetween, vehicleOf } from './simulation.ts';

const WALK_SPEED = 1.2;
const DETOUR = 1.3;

interface Place {
  lat: number;
  lon: number;
  name?: string | null;
}

const placeOf = (stop: Stop) => ({ name: stop.name, stopId: stop.id, lat: stop.lat, lon: stop.lon, platform: stop.platform });
const walkSeconds = (a: Place, b: Place) => Math.ceil((distanceMeters(a.lat, a.lon, b.lat, b.lon) * DETOUR) / WALK_SPEED);

function rideLeg(trip: Trip, from: number, to: number): PlanLeg {
  const { pattern } = trip;
  const delay = vehicleOf(trip, now()) ? delayOf(trip, now()) : null;
  const time = (index: number) => trip.start + pattern.stops[index].offset;
  return {
    mode: pattern.kind,
    carrierId: pattern.carrierId,
    from: placeOf(platforms.get(pattern.stops[from].id)!),
    to: placeOf(platforms.get(pattern.stops[to].id)!),
    departure: time(from) + (delay ?? 0),
    arrival: time(to) + (delay ?? 0),
    scheduledDeparture: time(from),
    scheduledArrival: time(to),
    routeId: pattern.routeId,
    tripId: trip.tripId,
    headsign: pattern.headsign,
    stops: pattern.stops.slice(from, to + 1).map((stop, i) => {
      const { id, name, lat, lon } = platforms.get(stop.id)!;
      return { stopId: id, name, lat, lon, scheduled: time(from + i), expected: delay === null ? null : time(from + i) + delay };
    }),
    shape: pattern.shape,
    delay,
  };
}

const walkLeg = (from: Place, to: Place, departure: number): PlanLeg => ({
  mode: 'walk',
  from,
  to,
  departure,
  arrival: departure + walkSeconds(from, to),
  stops: [],
  shape: null,
});

function itineraryOf(legs: PlanLeg[]): Itinerary {
  const rides = legs.filter((leg) => leg.mode !== 'walk');
  return {
    departure: legs[0].departure,
    arrival: legs[legs.length - 1].arrival,
    transfers: Math.max(0, rides.length - 1),
    walkMeters: Math.round(legs.filter((leg) => leg.mode === 'walk').reduce((sum, leg) => sum + (leg.arrival - leg.departure) * WALK_SPEED, 0)),
    legs,
    carriers: [...new Set(rides.map((leg) => leg.carrierId!))],
  };
}

/** One or two rides without leaving town. */
function planLocal(from: Place, to: Place, time: number, maxWalk: number, usable: Pattern[]): Itinerary[] {
  const near = (place: Place, stop: { id: string }) => {
    const { lat, lon } = platforms.get(stop.id)!;
    const distance = distanceMeters(place.lat, place.lon, lat, lon);
    return distance * DETOUR <= maxWalk ? distance : Infinity;
  };
  const closest = (pattern: Pattern, place: Place) => {
    let best = { index: -1, distance: Infinity };
    pattern.stops.forEach((stop, index) => {
      const distance = near(place, stop);
      if (distance < best.distance) best = { index, distance };
    });
    return best.index;
  };
  const nextTrip = (pattern: Pattern, index: number, after: number) =>
    tripsBetween(pattern, after - 1800, after + 3600).find((trip) => !trip.cancelled && trip.start + pattern.stops[index].offset >= after);
  const found: Itinerary[] = [];
  const push = (legs: PlanLeg[]) => found.push(itineraryOf(legs));
  const starts = usable.map((pattern) => ({ pattern, index: closest(pattern, from) })).filter((item) => item.index >= 0);
  const ends = usable.map((pattern) => ({ pattern, index: closest(pattern, to) })).filter((item) => item.index >= 0);
  for (const start of starts) {
    const board = platforms.get(start.pattern.stops[start.index].id)!;
    const first = nextTrip(start.pattern, start.index, time + walkSeconds(from, board));
    if (!first) continue;
    for (const end of ends) {
      const exit = platforms.get(end.pattern.stops[end.index].id)!;
      if (end.pattern === start.pattern) {
        if (end.index <= start.index) continue;
        const bus = rideLeg(first, start.index, end.index);
        push([walkLeg(from, bus.from, bus.departure - walkSeconds(from, board)), bus, walkLeg(bus.to, to, bus.arrival)]);
        continue;
      }
      let change: { a: number; b: number } | null = null;
      for (let a = start.index + 1; a < start.pattern.stops.length && !change; a++) {
        const p = platforms.get(start.pattern.stops[a].id)!;
        const b = end.pattern.stops.findIndex((stop, i) => {
          const q = platforms.get(stop.id)!;
          return i < end.index && distanceMeters(p.lat, p.lon, q.lat, q.lon) < 120;
        });
        if (b >= 0) change = { a, b };
      }
      if (!change) continue;
      const one = rideLeg(first, start.index, change.a);
      const boarding = placeOf(platforms.get(end.pattern.stops[change.b].id)!);
      const walk = walkLeg(one.to, boarding, one.arrival);
      const second = nextTrip(end.pattern, change.b, walk.arrival + 60);
      if (!second) continue;
      const two = rideLeg(second, change.b, end.index);
      push([walkLeg(from, one.from, one.departure - walkSeconds(from, board)), one, walk, two, walkLeg(placeOf(exit), to, two.arrival)]);
    }
  }
  return found.sort(byArrival);
}

const byArrival = (a: Itinerary, b: Itinerary) => a.arrival - b.arrival || a.transfers - b.transfers;
/** Time to change when a train is involved. */
const TRAIN_CHANGE = 240;
/** How far a station is still worth a ride. */
const REACH = 9000;

/** On foot when it is close, else with the first local ride. */
function reach(from: Place, to: Place, time: number, maxWalk: number, usable: Pattern[]): PlanLeg[] | null {
  if (distanceMeters(from.lat, from.lon, to.lat, to.lon) * DETOUR <= maxWalk) return [walkLeg(from, to, time)];
  return planLocal(from, to, time, maxWalk, usable)[0]?.legs ?? null;
}

/** A train, with what brings to the station and what goes on from there. */
function planByTrain(from: Place, to: Place, time: number, maxWalk: number, usable: Pattern[]): Itinerary[] {
  const local = usable.filter(({ kind }) => kind !== 'train');
  const nearest = ({ stops }: Pattern, place: Place) => {
    const distances = stops.map(({ id }) => distanceMeters(place.lat, place.lon, platforms.get(id)!.lat, platforms.get(id)!.lon));
    const best = Math.min(...distances);
    return best <= REACH ? distances.indexOf(best) : -1;
  };
  return usable.flatMap((pattern) => {
    if (pattern.kind !== 'train') return [];
    const [a, b] = [nearest(pattern, from), nearest(pattern, to)];
    if (a < 0 || b <= a) return [];
    const [board, exit] = [a, b].map((index) => placeOf(platforms.get(pattern.stops[index].id)!));
    const access = reach(from, board, time, maxWalk, local);
    if (!access) return [];
    const ready = access[access.length - 1].arrival + TRAIN_CHANGE;
    const trip = tripsBetween(pattern, ready - 1800, ready + 7200).find((item) => !item.cancelled && item.start + pattern.stops[a].offset >= ready);
    if (!trip) return [];
    const ride = rideLeg(trip, a, b);
    // On foot, there is no reason to leave early.
    const start = access.length === 1 ? [walkLeg(from, board, ride.departure - TRAIN_CHANGE - (access[0].arrival - access[0].departure))] : access;
    const egress = reach(exit, to, ride.arrival + TRAIN_CHANGE, maxWalk, local);
    return egress ? [itineraryOf([...start, ride, ...egress])] : [];
  });
}

export function plan(from: Place, to: Place, time: number, maxWalk: number, filter: Filter = EVERYTHING): Itinerary[] {
  const usable = patterns.filter(acceptsPattern(filter));
  const local = usable.filter(({ kind }) => kind !== 'train');
  return [...planLocal(from, to, time, maxWalk, local), ...planByTrain(from, to, time, maxWalk, usable)].sort(byArrival).slice(0, 5);
}
