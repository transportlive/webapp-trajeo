/**
 * Version 1.1 of the contract for the mock server: addresses, bodies, zones and dashboards.
 * Made-up on purpose, with the awkward cases: hours and days without recording, lines with too few
 * passages, unknown bodies, and errors. An address search for "panne" answers 503.
 */
import { createHash, randomUUID } from 'node:crypto';
import type {
  Commute,
  Coverage,
  DayCount,
  GeoPlace,
  HourCount,
  RouteDelay,
  Widget,
  WidgetResult,
  Zone,
  ZoneArea,
  ZoneHistory,
  ZoneRequest,
} from '../../src/api/types.ts';
import { distanceMeters } from '../../src/lib/geo.ts';
import type { Pattern } from './simulation.ts';
import { delayOf, patterns, platformIdsOf, routeById, stations, tripsBetween } from './simulation.ts';

export class Refusal extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

const HOUR = 3600;
const DAY = 86_400;
const MIN_SAMPLE = 5;
const hash = (text: string) => createHash('sha256').update(text).digest().readUInt32LE(0);
const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const localParts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
function localOf(seconds: number) {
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

// --- Addresses ---------------------------------------------------------------

const STREETS = ['Rue de Fer', 'Rue de la Station', 'Place d’Armes', 'Rue Neuve', 'Avenue Reine Astrid', 'Rue du Moulin', 'Chaussée de Louvain', 'Rue de l’Église'];
const localityOf = (stopName: string) => /^((?:[\p{Lu}'’-]+\s)+)/u.exec(`${stopName} `)?.[1].trim();

interface Street extends GeoPlace {
  search: string;
}
const streets: Street[] = [];
const places: Street[] = [];
for (const stop of stations.values()) {
  const upper = localityOf(stop.name);
  if (!upper || places.some((place) => fold(place.municipality!) === fold(upper))) continue;
  const municipality = upper.toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toUpperCase());
  const postalCode = String(1300 + (hash(upper) % 6500));
  places.push({ kind: 'place', label: `${postalCode} ${municipality}`, municipality, postalCode, lat: stop.lat, lon: stop.lon, stopId: null, search: fold(`${municipality} ${postalCode}`) });
  STREETS.forEach((street, i) => {
    const angle = (i / STREETS.length) * 2 * Math.PI;
    streets.push({
      kind: 'street',
      label: `${street}, ${postalCode} ${municipality}`,
      municipality,
      postalCode,
      lat: stop.lat + 0.003 * Math.sin(angle),
      lon: stop.lon + 0.005 * Math.cos(angle),
      stopId: null,
      search: fold(`${street} ${postalCode} ${municipality}`).replace(/[’']/g, ' '),
    });
  });
}
/** "Rue de Fer, 5000 Namur" with a house number. */
const numbered = ({ label }: Street, number: string) => label.replace(', ', ` ${number}, `);
const publicPlace = ({ search: _search, ...place }: Street): GeoPlace => place;

const isPoint = (value: any): value is { lat: number; lon: number } => typeof value?.lat === 'number' && typeof value?.lon === 'number';

export function geocode(body: any): { items: GeoPlace[] } {
  if (typeof body.query !== 'string' || body.query.length > 200) throw new Refusal(400, 'bad_request');
  const words = fold(body.query).replace(/[’',]/g, ' ').split(/\s+/).filter(Boolean);
  if (words.includes('panne')) throw new Refusal(503, 'unavailable');
  if (words.join('').length < 2) return { items: [] };
  const number = words.find((word) => /^\d{1,3}[a-z]?$/.test(word));
  // The highest numbers are missing from the register.
  const known = number !== undefined && Number.parseInt(number, 10) < 900;
  const wanted = words.filter((word) => word !== number);
  if (wanted.length === 0) return { items: [] };
  const matches = (text: string) => wanted.every((word) => ` ${text}`.includes(` ${word}`));
  const near = isPoint(body.near) ? body.near : null;
  const distance = (place: { lat: number; lon: number }) => (near ? distanceMeters(near.lat, near.lon, place.lat, place.lon) : 0);
  const stops = [...stations.values()]
    .filter((stop) => matches(fold(stop.name)))
    .map((stop): GeoPlace => ({ kind: 'stop', label: stop.name, municipality: null, postalCode: null, lat: stop.lat, lon: stop.lon, stopId: stop.id }));
  const found = [
    ...places.filter((place) => matches(place.search)).map(publicPlace),
    ...streets.filter((street) => matches(street.search)).map((street): GeoPlace =>
      known ? { ...publicPlace(street), kind: 'address', label: numbered(street, number), lat: street.lat + Number.parseInt(number, 10) * 1e-5 } : publicPlace(street),
    ),
  ].sort((a, b) => distance(a) - distance(b));
  return { items: [...found, ...stops.slice(0, 3)].slice(0, Math.min(20, body.limit ?? 8)) };
}

export function reverseGeocode(body: any): { item: GeoPlace | null } {
  if (!isPoint(body)) throw new Refusal(400, 'bad_request');
  let best: Street | null = null;
  let distance = 3_000;
  for (const street of streets) {
    const away = distanceMeters(body.lat, body.lon, street.lat, street.lon);
    if (away < distance) [best, distance] = [street, away];
  }
  if (!best) return { item: null };
  return { item: { ...publicPlace(best), kind: 'address', label: numbered(best, String(1 + (Math.round(distance / 10) % 90))), lat: body.lat, lon: body.lon } };
}

// --- Statistics ----------------------------------------------------------------

interface Passage {
  routeId: string;
  time: number;
  delay: number | null;
  cancelled: boolean;
}

const quantile = (values: number[], q: number) => {
  // The nine-out-of-ten figure of a few values would be the delay of one single bus.
  if (values.length < (q > 0.5 ? 2 * MIN_SAMPLE : MIN_SAMPLE)) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
};
const delaysOf = (list: Passage[]) => list.flatMap(({ delay }) => (delay === null ? [] : [delay]));
const onTimeShare = (list: Passage[]) => {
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

function passagesWhere(when: When, from: number, to: number, now: number): Passage[] {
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

function entryOffset(pattern: Pattern, { center, radiusMeters }: Pick<ZoneRequest, 'center' | 'radiusMeters'>): number | null {
  const index = pattern.path.points.findIndex(([lon, lat]) => distanceMeters(center.lat, center.lon, lat, lon) <= radiusMeters);
  if (index < 0) return null;
  const along = pattern.path.cumulative[index];
  const next = pattern.stops.findIndex((stop) => stop.along >= along);
  if (next < 1) return pattern.stops[Math.max(0, next)].offset;
  const [a, b] = [pattern.stops[next - 1], pattern.stops[next]];
  return Math.round(a.offset + ((b.offset - a.offset) * (along - a.along)) / Math.max(1, b.along - a.along));
}

function coverageOf(from: number, to: number, now: number): Coverage {
  let recorded = 0;
  let total = 0;
  for (let time = from; time < to; time += 600) {
    total++;
    if (isRecorded(time, now)) recorded++;
  }
  return { from, to, observedShare: total ? recorded / total : 0 };
}

function perDay(list: Passage[], from: number, to: number, now: number) {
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

function perHour(list: Passage[], from: number, to: number, now: number) {
  const byHour = groupBy(list, ({ time }) => localOf(time).hour);
  const hours = new Set<number>();
  for (let time = from; time < to; time += 1800) if (isRecorded(time, now)) hours.add(localOf(time).hour);
  return [...hours].sort((a, b) => a - b).map((hour) => ({ hour, passages: byHour.get(hour) ?? [] }));
}

/** Published numbers: the nearest multiple of 5, or nothing under 5. */
export const publish = (count: number) => (count < MIN_SAMPLE ? null : Math.round(count / 5) * 5);

const dayCounts = (list: Passage[], from: number, to: number, now: number): DayCount[] =>
  perDay(list, from, to, now).map(({ date, observedShare, passages }) => ({ date, observedShare, passages: publish(passages.length), medianDelay: quantile(delaysOf(passages), 0.5) }));
const hourCounts = (list: Passage[], from: number, to: number, now: number): HourCount[] =>
  perHour(list, from, to, now).map(({ hour, passages }) => ({ hour, count: publish(passages.length), medianDelay: quantile(delaysOf(passages), 0.5) }));
const routeDelays = (list: Passage[]): RouteDelay[] =>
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
  if (!valid) throw new Refusal(400, 'bad_request');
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
  const list = passagesWhere((pattern) => (asked.routes?.length && !asked.routes.includes(pattern.routeId) ? null : entryOffset(pattern, zone)), zone.from, to, now);
  return {
    demo: true,
    zone,
    coverage: coverageOf(zone.from, to, now),
    passages: publish(list.length),
    medianDelay: quantile(delaysOf(list), 0.5),
    vehiclesPerHour: hourCounts(list, zone.from, to, now),
    routes: zoneRoutes(list),
    days: dayCounts(list, zone.from, to, now),
  };
}

// --- Account -------------------------------------------------------------------

export interface Boards {
  zones: Map<string, Zone>;
  commutes: Map<string, Commute>;
  widgets: Widget[] | null;
}
export const emptyBoards = (): Boards => ({ zones: new Map(), commutes: new Map(), widgets: null });

const MAX = { zones: 10, commutes: 5, widgets: 12 };

export function saveItem(boards: Boards, resource: 'zones' | 'commutes', itemId: string | null, body: any): Zone | Commute {
  const items = boards[resource] as Map<string, Zone | Commute>;
  const known = itemId ? items.get(itemId) : undefined;
  if (itemId && !known) throw new Refusal(404, 'not_found');
  if (!itemId && items.size >= MAX[resource]) throw new Refusal(409, 'conflict');
  const item = { ...known, ...body, id: known?.id ?? randomUUID() };
  const name = String(item.name ?? '').trim();
  const valid = resource === 'zones' ? isPoint(item.center) && item.radiusMeters >= 100 && item.radiusMeters <= 5000 : item.fromStopId && item.toStopId && item.days?.length && item.between?.length === 2;
  if (!name || name.length > 60 || !valid) throw new Refusal(400, 'bad_request');
  items.set(item.id, item);
  return item;
}

export function removeItem(boards: Boards, resource: 'zones' | 'commutes', itemId: string) {
  if (!boards[resource].delete(itemId)) throw new Refusal(404, 'not_found');
}

/** Built from the favourites the first time, like the real server. */
export function dashboardOf(boards: Boards, favorites: { kind: string; id: string }[]): Widget[] {
  if (boards.widgets) return boards.widgets;
  const route = favorites.find((item) => item.kind === 'route')?.id;
  const stop = favorites.find((item) => item.kind === 'stop')?.id;
  return [
    ...(route ? [{ id: 'd1', type: 'routePunctuality' as const, params: { routeId: route } }, { id: 'd2', type: 'routeByHour' as const, params: { routeId: route } }] : []),
    ...(stop ? [{ id: 'd3', type: 'stopReliability' as const, params: { stopId: stop } }] : []),
    { id: 'd4', type: 'disruptions', params: {} },
    { id: 'd5', type: 'contributions', params: {} },
  ];
}

export function saveDashboard(boards: Boards, body: any): Widget[] {
  if (!Array.isArray(body.widgets)) throw new Refusal(400, 'bad_request');
  if (body.widgets.length > MAX.widgets) throw new Refusal(409, 'conflict');
  boards.widgets = body.widgets;
  return body.widgets;
}

/** Start of a period. Twelve months begin on the first of a month, at midnight in Brussels. */
export function periodStart(period: string, now: number): number | null {
  if (period === '7d') return now - 7 * DAY;
  if (period === '30d') return now - 30 * DAY;
  if (period !== '12m') return null;
  const [year, month] = localOf(now).date.split('-').map(Number);
  // The same month a year ago, in full, whatever the day.
  const start = Date.UTC(year - 1, month - 1, 1) / 1000;
  return start - localOf(start).hour * HOUR;
}
/** The mock has recorded for this long: a year is mostly empty, as with a young server. */
const AGGREGATE_DAYS = 45;

export function dashboardData(boards: Boards, favorites: { kind: string; id: string }[], points: number, period: string, now: number): WidgetResult[] {
  const asked = periodStart(period, now);
  if (asked === null) throw new Refusal(400, 'bad_request');
  const length = now - asked;
  const from = Math.max(asked, now - AGGREGATE_DAYS * DAY);
  const whole = { from: asked, to: now, observedShare: (coverageOf(from, now, now).observedShare * (now - from)) / length };
  const followed = new Set(favorites.filter((item) => item.kind === 'route').map((item) => item.id));

  return dashboardOf(boards, favorites).map(({ id, type, params }): WidgetResult => {
    const answer = (sample: number, data: unknown): WidgetResult => ({ id, type, coverage: whole, sample, data: sample < MIN_SAMPLE ? null : data });
    const ofRoute = (routeId: string) => passagesWhere((pattern) => (pattern.routeId === routeId ? 0 : null), from, now, now);
    switch (type) {
      case 'routePunctuality': {
        const own = ofRoute(params.routeId);
        const days = perDay(own, from, now, now).map(({ date, observedShare, passages }) => ({
          date,
          observedShare,
          passages: passages.length,
          onTimeShare: onTimeShare(passages),
          networkOnTimeShare: 0.72 + (hash(date) % 100) / 900,
        }));
        return answer(own.length, { onTimeShare: onTimeShare(own), networkOnTimeShare: 0.77, days });
      }
      case 'routeByHour': {
        const own = ofRoute(params.routeId);
        return answer(own.length, {
          hours: perHour(own, from, now, now).map(({ hour, passages }) => ({
            hour,
            passages: passages.length,
            medianDelay: quantile(delaysOf(passages), 0.5),
            p90Delay: quantile(delaysOf(passages), 0.9),
          })),
        });
      }
      case 'stopReliability': {
        const ids = new Set(platformIdsOf(params.stopId));
        const list = passagesWhere((pattern) => pattern.stops.find((stop) => ids.has(stop.id))?.offset ?? null, from, now, now);
        const delays = delaysOf(list);
        return answer(list.length, { medianDelay: quantile(delays, 0.5), p90Delay: quantile(delays, 0.9), onTimeShare: onTimeShare(list), routes: routeDelays(list) });
      }
      case 'commute': {
        const commute = boards.commutes.get(params.commuteId);
        if (!commute) return { ...answer(0, null), coverage: null };
        const [start, end] = [new Set(platformIdsOf(commute.fromStopId)), new Set(platformIdsOf(commute.toStopId))];
        const [first, last] = commute.between.map((text) => Number(text.slice(0, 2)) * 60 + Number(text.slice(3, 5)));
        const list = passagesWhere(
          (pattern) => {
            const a = pattern.stops.findIndex((stop) => start.has(stop.id));
            const b = pattern.stops.findIndex((stop) => end.has(stop.id));
            return a >= 0 && b > a ? pattern.stops[a].offset : null;
          },
          from,
          now,
          now,
        ).filter(({ time }) => {
          const { hour } = localOf(time);
          return hour * 60 >= first - 60 && hour * 60 <= last;
        });
        const cancelled = list.filter((item) => item.cancelled).length;
        const margin = Math.ceil((quantile(delaysOf(list), 0.9) ?? 0) / 60) + 20;
        const leave = Math.max(0, last - margin);
        return answer(list.length, {
          usualDelay: quantile(delaysOf(list), 0.5),
          cancelledShare: cancelled / Math.max(1, list.length),
          departureFor90: `${String(Math.floor(leave / 60)).padStart(2, '0')}:${String(leave % 60).padStart(2, '0')}`,
          arriveBy: commute.between[1],
          departureRouteId: list[0]?.routeId ?? null,
          departureSample: Math.min(20, list.length),
          departureOnTimeShare: 0.95,
          departureDate: localOf(now + DAY).date,
        });
      }
      case 'zoneActivity': {
        const saved = boards.zones.get(params.zoneId);
        if (!saved) return { ...answer(0, null), coverage: null };
        const zone = roundZone({ ...saved, from: asked, to: now }, now);
        const list = passagesWhere((pattern) => entryOffset(pattern, zone), from, now, now);
        return answer(publish(list.length) ?? 0, { zone, passages: publish(list.length), medianDelay: quantile(delaysOf(list), 0.5), hours: hourCounts(list, from, now, now), days: dayCounts(list, from, now, now) });
      }
      case 'crowdingByHour': {
        // Reports are rare: one line in two stays under the threshold.
        const base = hash(params.routeId) % 2 ? 1 : 9;
        const hours = [7, 8, 9, 12, 16, 17, 18].map((hour) => {
          const reports = base === 1 ? (hour === 8 ? 3 : 0) : base + (hour % 5) * 2;
          const full = Math.floor(reports * (hour === 8 || hour === 17 ? 0.4 : 0.1));
          const standing = Math.floor((reports - full) * 0.5);
          return { hour, reports, full, standing, seats: reports - full - standing };
        });
        return answer(hours.reduce((sum, item) => sum + item.reports, 0), { hours });
      }
      case 'disruptions': {
        const list = passagesWhere((pattern) => (followed.has(pattern.routeId) ? 0 : null), from, now, now);
        const rows = [...followed]
          .filter((routeId) => routeById.has(routeId))
          .map((routeId) => ({ routeId, cancelled: list.filter((item) => item.routeId === routeId && item.cancelled).length, alerts: hash(routeId) % 3 }));
        const data = { cancelled: rows.reduce((sum, row) => sum + row.cancelled, 0), alerts: rows.reduce((sum, row) => sum + row.alerts, 0), routes: rows };
        // An alert in force is shown whatever the sample.
        return data.alerts > 0 ? { ...answer(list.length, data), data } : answer(list.length, data);
      }
      default:
        // Counted, not estimated: no threshold.
        return { id, type, coverage: null, sample: points / 5, data: { reports: points / 5, confirmed: Math.floor(points / 10), confirmations: Math.floor(points / 15), points } };
    }
  });
}
