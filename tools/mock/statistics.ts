import type { Coverage, DayCount, HourCount, RouteDelay } from '../../src/models/history.ts';
import type { ZoneArea, ZoneHistory, ZoneRequest } from '../../src/models/zone.ts';
import { distanceMeters } from '../../src/lib/geo.ts';
import { isPoint } from './addresses.ts';
import { Failure, hash } from './http.ts';
import { carriers } from './carriers.ts';
import type { Pattern } from './data.ts';
import { patterns } from './data.ts';
import { delayOf, isEstimated, tripsBetween } from './simulation.ts';

export const HOUR = 3600;
export const DAY = 86_400;
export const MIN_SAMPLE = 5;

const localParts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
export function localOf(seconds: number) {
  const parts = Object.fromEntries(localParts.formatToParts(seconds * 1000).map(({ type, value }) => [type, value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
}

/** One day in six was not recorded, and another one lacks the hours around noon. The last hours are always there. */
export function isRecorded(time: number, now: number): boolean {
  if (time > now) return false;
  if (time > now - 4 * HOUR) return true;
  // Close enough to the local day for a mock.
  const local = time + HOUR;
  const day = Math.floor(local / DAY) % 6;
  const hour = Math.floor((local % DAY) / HOUR);
  return !(day === 2 || (day === 4 && hour >= 9 && hour < 14));
}

interface Passage {
  routeId: string;
  time: number;
  delay: number | null;
  cancelled: boolean;
}

export const quantile = (values: number[], q: number) => {
  // The nine-out-of-ten figure of a few values would be the delay of one single bus.
  if (values.length < (q > 0.5 ? 2 * MIN_SAMPLE : MIN_SAMPLE)) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
};
export const delaysOf = (list: Passage[]) => list.flatMap(({ delay }) => (delay === null ? [] : [delay]));
export const onTimeShare = (list: Passage[]) => {
  const delays = delaysOf(list);
  return delays.length < MIN_SAMPLE ? null : delays.filter((delay) => delay >= -60 && delay < 180).length / delays.length;
};

function groupBy<K>(list: Passage[], keyOf: (passage: Passage) => K): Map<K, Passage[]> {
  const groups = new Map<K, Passage[]>();
  for (const passage of list) {
    const key = keyOf(passage);
    groups.set(key, [...(groups.get(key) ?? []), passage]);
  }
  return groups;
}

/** Scheduled time, since the start of the trip, at which each pattern does what the caller looks for. */
type When = (pattern: Pattern) => number | null;

/** Trips kept out of ten, per hour: the simulation itself runs around the clock. */
const TRAFFIC = [1, 1, 1, 1, 1, 3, 6, 10, 10, 7, 6, 6, 7, 6, 6, 8, 10, 10, 8, 5, 3, 3, 3, 2];

/** Only measured positions are recorded. */
export const recordedCarriers = carriers.filter(({ capabilities }) => capabilities.positions === 'measured').map(({ id }) => id);

export function passagesWhere(when: When, from: number, to: number, now: number): Passage[] {
  const found: Passage[] = [];
  for (const pattern of patterns) {
    const offset = when(pattern);
    if (offset === null) continue;
    // The first lines of the list hardly ever run: they show what a small sample looks like.
    const rare = pattern.index % 11 === 0;
    for (const trip of tripsBetween(pattern, from, to)) {
      const time = trip.start + offset;
      if (time < from || time > to || !isRecorded(time, now) || (rare && hash(trip.tripId) % 400 !== 0)) continue;
      const { hour } = localOf(time);
      if (hash(trip.tripId) % 10 >= TRAFFIC[hour]) continue;
      found.push({ routeId: pattern.routeId, time, delay: trip.cancelled ? null : delayOf(trip, time), cancelled: trip.cancelled });
    }
  }
  return found;
}

export function entryOffset(pattern: Pattern, { center, radiusMeters }: Pick<ZoneRequest, 'center' | 'radiusMeters'>): number | null {
  const index = pattern.path.points.findIndex(([lon, lat]) => distanceMeters(center.lat, center.lon, lat, lon) <= radiusMeters);
  if (index < 0) return null;
  const along = pattern.path.cumulative[index];
  const next = pattern.stops.findIndex((stop) => stop.along >= along);
  if (next < 1) return pattern.stops[Math.max(0, next)].offset;
  const [a, b] = [pattern.stops[next - 1], pattern.stops[next]];
  return Math.round(a.offset + ((b.offset - a.offset) * (along - a.along)) / Math.max(1, b.along - a.along));
}

export function coverageOf(from: number, to: number, now: number): Coverage {
  let recorded = 0;
  let total = 0;
  for (let time = from; time < to; time += 600) {
    total++;
    if (isRecorded(time, now)) recorded++;
  }
  return { from, to, observedShare: total ? recorded / total : 0 };
}

export function perDay(list: Passage[], from: number, to: number, now: number) {
  const byDate = groupBy(list, ({ time }) => localOf(time).date);
  const steps = new Map<string, { recorded: number; total: number }>();
  for (let time = from; time < to; time += 600) {
    const { date } = localOf(time);
    const day = steps.get(date) ?? { recorded: 0, total: 0 };
    day.total++;
    if (isRecorded(time, now)) day.recorded++;
    steps.set(date, day);
  }
  return [...steps]
    .filter(([, { recorded }]) => recorded > 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, { recorded, total }]) => ({ date, observedShare: recorded / total, passages: byDate.get(date) ?? [] }));
}

export function perHour(list: Passage[], from: number, to: number, now: number) {
  const byHour = groupBy(list, ({ time }) => localOf(time).hour);
  const hours = new Set<number>();
  for (let time = from; time < to; time += 1800) if (isRecorded(time, now)) hours.add(localOf(time).hour);
  return [...hours].sort((a, b) => a - b).map((hour) => ({ hour, passages: byHour.get(hour) ?? [] }));
}

/** Published numbers: the nearest multiple of 5, or nothing under 5. */
export const publish = (count: number) => (count < MIN_SAMPLE ? null : Math.round(count / 5) * 5);

export const dayCounts = (list: Passage[], from: number, to: number, now: number): DayCount[] =>
  perDay(list, from, to, now).map(({ date, observedShare, passages }) => ({ date, observedShare, passages: publish(passages.length), medianDelay: quantile(delaysOf(passages), 0.5) }));
export const hourCounts = (list: Passage[], from: number, to: number, now: number): HourCount[] =>
  perHour(list, from, to, now).map(({ hour, passages }) => ({ hour, count: publish(passages.length), medianDelay: quantile(delaysOf(passages), 0.5) }));
export const routeDelays = (list: Passage[]): RouteDelay[] =>
  [...groupBy(list, ({ routeId }) => routeId)]
    .map(([routeId, passages]) => ({
      routeId,
      passages: passages.length,
      medianDelay: quantile(delaysOf(passages), 0.5),
      p90Delay: quantile(delaysOf(passages), 0.9),
      onTimeShare: onTimeShare(passages),
    }))
    .sort((a, b) => b.passages - a.passages);

export function readZone(body: any, now: number, retentionSeconds: number, maxSeconds = retentionSeconds): ZoneRequest {
  const { center, radiusMeters, from, to } = body;
  const valid =
    isPoint(center) && radiusMeters >= 100 && radiusMeters <= 5000 && from < to && to - from <= maxSeconds + 60 && from >= now - retentionSeconds - DAY;
  if (!valid) throw new Failure(400, 'bad_request');
  return body as ZoneRequest;
}

/** Like the real server: circles on a grid of about 250 m, and whole hours that are over. */
export function roundZone({ center, radiusMeters, from, to }: Omit<ZoneRequest, 'routes'>, now: number): ZoneArea {
  const snap = (value: number, step: number) => Number((Math.round(value / step) * step).toFixed(5));
  const end = Math.min(Math.ceil(to / HOUR), Math.floor(now / HOUR)) * HOUR;
  return {
    center: { lat: snap(center.lat, 0.00225), lon: snap(center.lon, 0.00353) },
    radiusMeters: Math.min(5000, Math.max(250, Math.round(radiusMeters / 250) * 250)),
    from: Math.min(Math.floor(from / HOUR) * HOUR, end - HOUR),
    to: end,
  };
}

/** Lines of a zone: a rare one is left out, the others are rounded. */
const zoneRoutes = (list: Passage[]): RouteDelay[] =>
  routeDelays(list).flatMap((item) => {
    const passages = publish(item.passages);
    return passages === null ? [] : [{ ...item, passages, onTimeShare: item.onTimeShare === null ? null : Math.round(item.onTimeShare * 20) / 20 }];
  });

export function zoneHistory(asked: ZoneRequest, now: number): ZoneHistory {
  const zone = roundZone(asked, now);
  const { to } = zone;
  const list = passagesWhere((pattern) => (isEstimated(pattern) || (asked.routes?.length && !asked.routes.includes(pattern.routeId)) ? null : entryOffset(pattern, zone)), zone.from, to, now);
  return {
    demo: true,
    zone,
    carriers: recordedCarriers,
    coverage: coverageOf(zone.from, to, now),
    passages: publish(list.length),
    medianDelay: quantile(delaysOf(list), 0.5),
    vehiclesPerHour: hourCounts(list, zone.from, to, now),
    routes: zoneRoutes(list),
    days: dayCounts(list, zone.from, to, now),
  };
}
