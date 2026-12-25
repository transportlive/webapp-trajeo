import type { Itinerary, PlanResult } from '@/models/itinerary';
import { fromWallClock, parseTime, wallClock } from '@/lib/brussels';
import type { LatLon } from '@/lib/geo';
import { createStore } from '@/lib/store';

export interface TripPlace extends LatLon {
  name: string;
}

export type TripWhen = { mode: 'now' } | { mode: 'leave' | 'arrive'; time: string; day: 'today' | 'tomorrow' };

/** Kept in memory only: where someone goes is forgotten when the app closes. */
export const trip = createStore({
  from: null as TripPlace | null,
  to: null as TripPlace | null,
  when: { mode: 'now' } as TripWhen,
  result: null as PlanResult | null,
  /** What `result` answers, places aside. */
  criteria: '',
  selected: null as Itinerary | null,
  /** Between which places `selected` goes, and the walk that was allowed: the search may have changed since. */
  selectedFor: null as { from: TripPlace; to: TripPlace; maxWalkMeters: number } | null,
});

export function setTripPlace(side: 'from' | 'to', place: TripPlace | null) {
  trip.set(side === 'from' ? { from: place, result: null } : { to: place, result: null });
}

/** Unix seconds of a wall-clock time in Brussels, `dayOffset` days after `now`. */
export function brusselsTime(now: number, time: string, dayOffset: number): number | null {
  const seconds = parseTime(time);
  if (seconds === null) return null;
  return fromWallClock(Math.floor(wallClock(now) / 86_400) * 86_400 + dayOffset * 86_400 + seconds);
}
