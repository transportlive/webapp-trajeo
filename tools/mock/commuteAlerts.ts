import type { Commute } from '../../src/models/commute.ts';
import type { CommuteAlert, CommuteDeparture, CommuteRule, Way } from '../../src/models/commuteAlert.ts';
import { requireAccount } from './accounts.ts';
import type { Boards } from './boards.ts';
import { carrierById } from './carriers.ts';
import type { Pattern } from './data.ts';
import { patterns, platformIdsOf, platforms, routeById } from './data.ts';
import type { Answer, Call } from './http.ts';
import { Failure, hash, jsonOf } from './http.ts';
import { now } from './settings.ts';
import type { Trip } from './simulation.ts';
import { tripsBetween } from './simulation.ts';

interface Found {
  trip: Trip;
  board: number;
  alight: number;
}

const HOURS = 3 * 3600;
const timeAt = ({ trip }: Found, index: number) => trip.start + trip.pattern.stops[index].offset;

/** Direct departures of the next hours between the two stops, the first ones first. */
function directs({ fromStopId, toStopId, routeIds }: Commute): Found[] {
  const [from, to] = [new Set(platformIdsOf(fromStopId)), new Set(platformIdsOf(toStopId))];
  const placesOf = (pattern: Pattern) => {
    const board = pattern.stops.findIndex((stop) => from.has(stop.id));
    const alight = pattern.stops.findIndex((stop, index) => index > board && to.has(stop.id));
    return board >= 0 && alight > 0 ? { board, alight } : null;
  };
  return patterns
    .filter((pattern) => routeIds.length === 0 || routeIds.includes(pattern.routeId))
    .flatMap((pattern) => {
      const places = placesOf(pattern);
      return places ? tripsBetween(pattern, now() - HOURS, now() + HOURS).map((trip) => ({ trip, ...places })) : [];
    })
    .filter((found) => timeAt(found, found.board) >= now())
    .sort((a, b) => timeAt(a, a.board) - timeAt(b, b.board));
}

function describe(found: Found): CommuteDeparture {
  const { pattern } = found.trip;
  return {
    departure: timeAt(found, found.board),
    arrival: timeAt(found, found.alight),
    kind: pattern.kind,
    carrierId: pattern.carrierId,
    routeId: pattern.routeId,
    line: routeById.get(pattern.routeId)!.shortName,
    headsign: pattern.headsign,
  };
}

const stopOf = ({ trip }: Found, index: number) => {
  const { id, name, platform } = platforms.get(trip.pattern.stops[index].id)!;
  return { stopId: id, name, platform };
};

function wayOf(found: Found): Way {
  const ride = { ...describe(found), tripId: found.trip.tripId, from: stopOf(found, found.board), to: stopOf(found, found.alight) };
  const mute = !carrierById.get(ride.carrierId)!.capabilities.delays;
  return { departure: ride.departure, arrival: ride.arrival, transfers: 0, walkMeters: 0, unconfirmed: mute ? [ride.carrierId] : [], rides: [ride] };
}

function ruleOf(commute: Commute, settings: object): CommuteRule {
  const [next] = directs(commute);
  const mute = next && !carrierById.get(next.trip.pattern.carrierId)!.capabilities.delays;
  return { ...(settings as CommuteRule), commuteId: commute.id, watch: !next ? 'noDirect' : mute ? 'notPublished' : 'on', next: next ? describe(next) : null };
}

/** Every watched journey has its first departure cancelled, so that there is something to see. */
function alertsOf({ commutes, rules, deletedAlerts }: Boards): CommuteAlert[] {
  return [...rules.keys()].flatMap((commuteId): CommuteAlert[] => {
    const [gone, next] = directs(commutes.get(commuteId)!);
    const id = `alert-${commuteId}`;
    if (!gone || deletedAlerts.has(id) || !carrierById.get(gone.trip.pattern.carrierId)!.capabilities.delays) return [];
    return [
      {
        ...describe(gone),
        id,
        commuteId,
        state: 'cancelled',
        reason: 'trip',
        from: stopOf(gone, gone.board).name,
        to: stopOf(gone, gone.alight).name,
        fresh: true,
        nextState: next ? 'found' : 'none',
        next: next ? wayOf(next) : null,
        createdAt: now() - 60,
        updatedAt: now() - 60 - (hash(id) % 60),
      },
    ];
  });
}

export async function commuteAlertRoutes({ request, path }: Call): Promise<Answer | undefined> {
  const [, resource, section, id, action] = path;
  if (resource !== 'me') return undefined;
  if (section === 'commute-alerts') {
    const { boards } = requireAccount(request);
    const items = alertsOf(boards);
    if (!id) return { json: { demo: true, rules: [...boards.rules].map(([commuteId, settings]) => ruleOf(boards.commutes.get(commuteId)!, settings)), items } };
    const alert = items.find((item) => item.id === id);
    if (!alert) throw new Failure(404, 'not_found');
    if (request.method !== 'DELETE') return { json: alert };
    boards.deletedAlerts.add(id);
    return { status: 204 };
  }
  if (section !== 'commutes' || action !== 'alert') return undefined;
  const { boards } = requireAccount(request);
  const commute = boards.commutes.get(id);
  if (!commute) throw new Failure(404, 'not_found');
  if (request.method === 'DELETE') {
    if (!boards.rules.delete(id)) throw new Failure(404, 'not_found');
    return { status: 204 };
  }
  const { minutesBefore = 30, departure = commute.between[0], quiet = null, showPlaces = false, language = 'fr' } = await jsonOf(request);
  if (minutesBefore < 10 || minutesBefore > 120 || departure < commute.between[0] || departure >= commute.between[1]) throw new Failure(400, 'bad_request');
  const settings = { minutesBefore, departure, quiet, showPlaces, language };
  boards.rules.set(id, settings);
  return { json: ruleOf(commute, settings) };
}
