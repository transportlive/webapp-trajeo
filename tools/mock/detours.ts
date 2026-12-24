/** Made-up detours: one of each state, on lines of the fixture, and what the operators announce. */
import type { AnnouncedDetour, Detour, DetourNotice, DetourState, DetourStop, DetourWay } from '../../src/models/detour.ts';
import type { Alert } from '../../src/models/alert.ts';
import type { Bbox } from '../../src/lib/geo.ts';
import { bboxOf, pointAlongPath } from '../../src/lib/geo.ts';
import { alerts } from './alerts.ts';
import type { Pattern } from './data.ts';
import { patterns, platformIdsOf, platforms } from './data.ts';
import type { Answer, Call } from './http.ts';
import { Failure, parseBbox } from './http.ts';
import { now } from './settings.ts';
import { hasTrips } from './simulation.ts';

const CASES: { state: DetourState; vehicles: number; startedMinutesAgo: number; seenMinutesAgo: number }[] = [
  { state: 'active', vehicles: 5, startedMinutesAgo: 95, seenMinutesAgo: 6 },
  { state: 'ending', vehicles: 8, startedMinutesAgo: 260, seenMinutesAgo: 25 },
  { state: 'unknown', vehicles: 3, startedMinutesAgo: 600, seenMinutesAgo: 240 },
  { state: 'over', vehicles: 6, startedMinutesAgo: 300, seenMinutesAgo: 30 },
];
/** Rank of the stop that is left out. */
const MISSED = 4;
const STEP_METERS = 60;
/** Degrees: how far the other way is from the line. */
const ASIDE = 0.003;

function encodePolyline(points: [number, number][]): string {
  let before = [0, 0];
  let text = '';
  for (const [lon, lat] of points) {
    const next = [Math.round(lat * 1e5), Math.round(lon * 1e5)];
    next.forEach((value, axis) => {
      const change = value - before[axis];
      let bits = change < 0 ? ~(change << 1) : change << 1;
      for (; bits >= 32; bits >>= 5) text += String.fromCharCode((32 | (bits & 31)) + 63);
      text += String.fromCharCode(bits + 63);
    });
    before = next;
  }
  return text;
}

/** The section from the stop before to the stop after, and a way around it. */
function wayOf(pattern: Pattern, state: DetourState): { way: DetourWay; bounds: Bbox } {
  const from = (pattern.stops[MISSED - 1].along + pattern.stops[MISSED].along) / 2;
  const to = (pattern.stops[MISSED].along + pattern.stops[MISSED + 1].along) / 2;
  const count = Math.max(4, Math.ceil((to - from) / STEP_METERS));
  const skipped = Array.from({ length: count + 1 }, (_, i) => pointAlongPath(pattern.path, from + ((to - from) * i) / count));
  const path = skipped.map(({ lat, lon }, i) => {
    const aside = ASIDE * Math.min(1, 3 * Math.min(i / count, 1 - i / count));
    return { lat: lat + aside, lon: lon + aside };
  });
  const encoded = (points: { lat: number; lon: number }[]) => encodePolyline(points.map(({ lat, lon }): [number, number] => [lon, lat]));
  return {
    way: { state, path: encoded(path), skipped: encoded(skipped), lines: [{ routeId: pattern.routeId, direction: pattern.dir, headsign: pattern.headsign }] },
    bounds: bboxOf([...skipped, ...path])!,
  };
}

const stopOf = (id: string, routeId: string): DetourStop => {
  const { name, lat, lon } = platforms.get(id)!;
  return { id, name, lat, lon, routeIds: [routeId] };
};

const noticeOf = (alert: Alert, samePlace: boolean): DetourNotice => ({
  alertId: alert.id,
  carrierId: alert.carrierId!,
  header: alert.header,
  description: alert.description,
  url: alert.url ?? null,
  samePlace,
});

/** The first pattern of the first lines that are long enough. */
const chosen = [...new Map(patterns.filter((pattern) => pattern.carrierId === 'tec' && pattern.stops.length > MISSED + 3).map((pattern) => [pattern.routeId, pattern])).values()];

function detours(): Detour[] {
  const time = Math.floor(now() / 300) * 300;
  return CASES.flatMap(({ state, vehicles, startedMinutesAgo, seenMinutesAgo }, index) => {
    const pattern = chosen[index];
    if (!pattern) return [];
    const { way, bounds } = wayOf(pattern, state);
    const alert = alerts.find((item) => item.active && item.effect === 4 && item.routeIds.includes(pattern.routeId));
    return {
      id: `mock-detour-${index}`,
      demo: true,
      state,
      confidence: vehicles >= 5 ? 'high' as const : 'medium' as const,
      since: time - startedMinutesAgo * 60,
      lastSeen: time - seenMinutesAgo * 60,
      ended: state === 'over' ? time - seenMinutesAgo * 60 : null,
      vehicles,
      bounds,
      ways: [way],
      stops: [stopOf(pattern.stops[MISSED].id, pattern.routeId)],
      notices: alert ? [noticeOf(alert, false)] : [],
    };
  });
}

function announced(): AnnouncedDetour[] {
  const items = alerts.filter((alert) => alert.active && alert.effect === 4 && patterns.some((pattern) => alert.routeIds.includes(pattern.routeId) && !hasTrips(pattern)));
  return items.map((alert) => ({ notice: noticeOf(alert, false), since: alert.periods[0]?.start ?? null, routeIds: alert.routeIds, stops: [] }));
}

const overlaps = (a: Bbox, b: Bbox) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];
const listOf = (params: URLSearchParams, name: string) => params.get(name)?.split(',') ?? null;

export function detourRoutes({ key, path, params }: Call): Answer | undefined {
  if (key === 'GET /v1/detours') {
    const [bbox, routeIds, stopIds, tripIds, carrierIds] = [parseBbox(params.get('bbox')), listOf(params, 'routes'), listOf(params, 'stops'), listOf(params, 'trips'), listOf(params, 'carriers')];
    const platformIds = stopIds?.flatMap(platformIdsOf);
    const source = params.get('source') ?? 'all';
    const observed = detours().flatMap((detour): Detour[] => {
      const { routeId } = detour.ways[0].lines[0];
      if (bbox && !overlaps(bbox, detour.bounds)) return [];
      if (routeIds && !routeIds.includes(routeId)) return [];
      if (carrierIds && !carrierIds.includes('tec')) return [];
      if (platformIds && !detour.stops.some((stop) => platformIds.includes(stop.id))) return [];
      if (!tripIds) return [detour];
      const pattern = patterns.find((item) => item.routeId === routeId)!;
      const concerned = tripIds.filter((id) => id.startsWith(`mock-${pattern.index}-`));
      if (!concerned.length || detour.state === 'over') return [];
      const [afterStopId, missed, beforeStopId] = pattern.stops.slice(MISSED - 1, MISSED + 2).map((stop) => stop.id);
      return [{ ...detour, passages: concerned.map((tripId) => ({ tripId, afterStopId, beforeStopId, missedStopIds: [missed] })) }];
    });
    const told = bbox || stopIds || tripIds ? [] : announced().filter((item) => (!routeIds || item.routeIds.some((id) => routeIds.includes(id))) && (!carrierIds || carrierIds.includes(item.notice.carrierId)));
    return { json: { detours: source === 'announced' ? [] : observed, announced: source === 'observed' ? [] : told } };
  }
  if (key.startsWith('GET /v1/detours/') && path.length === 3) {
    const found = detours().find((detour) => detour.id === path[2]);
    if (!found) throw new Failure(404, 'not_found');
    return { json: found };
  }
  return undefined;
}
