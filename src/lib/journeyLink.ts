import type { Itinerary, PlanLeg } from '@/models/itinerary';
import type { LatLon } from './geo';
import { formEncoded } from './stopLink';

export interface JourneyEnd extends LatLon {
  /** Empty when its name says something about the person, as "Home". */
  name: string;
}

/** What it takes to find a journey again: where, when and by which lines. Nothing about who sends it. */
export interface SharedJourney {
  from: JourneyEnd;
  to: JourneyEnd;
  /** Unix seconds when the person would leave without any delay: a bus may catch up on it. */
  at: number;
  maxWalkMeters: number;
  carriers: string[];
  /** Lines in travel order, and when the first one leaves according to the timetable. */
  routes: string[];
  first: number | null;
}

const MAX_NAME = 120;
const MAX_RIDES = 12;
const ID = /^[^\s<>"]{1,120}$/;
const rides = (legs: PlanLeg[]) => legs.filter((leg) => leg.mode !== 'walk');
const firstOf = (legs: PlanLeg[]) => {
  const [ride] = rides(legs);
  return ride ? (ride.scheduledDeparture ?? ride.departure) : null;
};

export function journeyOf(itinerary: Itinerary, from: JourneyEnd, to: JourneyEnd, maxWalkMeters: number): SharedJourney {
  const used = rides(itinerary.legs);
  const delay = used.length ? used[0].departure - (used[0].scheduledDeparture ?? used[0].departure) : 0;
  return {
    from,
    to,
    at: itinerary.departure - Math.max(0, delay),
    maxWalkMeters,
    carriers: [...new Set(used.flatMap((leg) => leg.carrierId ?? []))],
    routes: used.map((leg) => leg.routeId ?? ''),
    first: firstOf(itinerary.legs),
  };
}

const endText = ({ lat, lon, name }: JourneyEnd) => [lat.toFixed(5), lon.toFixed(5), name.slice(0, MAX_NAME)].join(',');

/**
 * Everything is after the "#": a browser keeps that part for itself, so the two places reach no server and no log
 * when the link is opened.
 */
export function journeyLink(origin: string, journey: SharedJourney): string {
  const fields: [string, string][] = [
    ['from', endText(journey.from)],
    ['to', endText(journey.to)],
    ['at', String(journey.at)],
    ['walk', String(journey.maxWalkMeters)],
    ['by', journey.carriers.join(',')],
    ['lines', journey.routes.map(encodeURIComponent).join(',')],
    ['first', String(journey.first ?? '')],
  ];
  return `${origin}/itinerary#${fields.map(([key, value]) => `${key}=${formEncoded(value)}`).join('&')}`;
}

function endOf(text: string | null): JourneyEnd | null {
  const match = /^(-?\d{1,2}\.\d{1,7}),(-?\d{1,3}\.\d{1,7}),(.*)$/s.exec(text ?? '');
  if (!match) return null;
  const [lat, lon] = [Number(match[1]), Number(match[2])];
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  // The link may come from anyone: one line of plain text.
  return { lat, lon, name: match[3].replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, MAX_NAME) };
}

/** Reads what follows the "#". Null when it is not the link of a journey. */
export function parseJourney(hash: string): SharedJourney | null {
  const fields = new URLSearchParams(hash.replace(/^#/, ''));
  const [from, to] = [endOf(fields.get('from')), endOf(fields.get('to'))];
  const seconds = (key: string) => (/^\d{9,11}$/.test(fields.get(key) ?? '') ? Number(fields.get(key)) : null);
  const at = seconds('at');
  const walk = Number(fields.get('walk'));
  if (!from || !to || at === null) return null;
  const list = (key: string) => (fields.get(key) || '').split(',').filter(Boolean);
  let routes: string[];
  try {
    routes = list('lines').map(decodeURIComponent);
  } catch {
    return null;
  }
  const carriers = list('by');
  if (routes.length > MAX_RIDES || carriers.length > MAX_RIDES || ![...routes, ...carriers].every((id) => ID.test(id))) return null;
  return { from, to, at, maxWalkMeters: Number.isInteger(walk) && walk >= 100 && walk <= 5000 ? walk : 1000, carriers, routes, first: seconds('first') };
}

/** The journey of the link among those that the server finds now: the same lines, the first one at the same time. */
export const sameJourney = (journey: SharedJourney, found: Itinerary[]): Itinerary | null =>
  found.find((item) => firstOf(item.legs) === journey.first && rides(item.legs).map((leg) => leg.routeId ?? '').join() === journey.routes.join()) ?? null;
