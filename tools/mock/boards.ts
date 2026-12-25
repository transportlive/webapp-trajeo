import { randomUUID } from 'node:crypto';
import type { Commute } from '../../src/models/commute.ts';
import type { ResultOf, Widget, WidgetData, WidgetResult, WidgetType } from '../../src/models/widget.ts';
import type { Zone } from '../../src/models/zone.ts';
import { requireAccount } from './accounts.ts';
import { isPoint } from './addresses.ts';
import type { Answer, Call } from './http.ts';
import { Failure, hash, jsonOf } from './http.ts';
import { feedTime, now } from './settings.ts';
import { carrierById } from './carriers.ts';
import { platformIdsOf, platforms, routeById } from './data.ts';
import { isEstimated } from './simulation.ts';
import { DAY, HOUR, MIN_SAMPLE, coverageOf, dayCounts, delaysOf, entryOffset, hourCounts, localOf, onTimeShare, passagesWhere, perDay, perHour, publish, quantile, recordedCarriers, roundZone, routeDelays } from './statistics.ts';

export interface Boards {
  zones: Map<string, Zone>;
  commutes: Map<string, Commute>;
  /** Of the commutes whose switch is on. */
  rules: Map<string, any>;
  deletedAlerts: Set<string>;
  widgets: Widget[] | null;
}
export const emptyBoards = (): Boards => ({ zones: new Map(), commutes: new Map(), rules: new Map(), deletedAlerts: new Set(), widgets: null });

const MAX = { zones: 10, commutes: 5, widgets: 12 };

export function saveItem(boards: Boards, resource: 'zones' | 'commutes', itemId: string | null, body: any): Zone | Commute {
  const items = boards[resource] as Map<string, Zone | Commute>;
  const known = itemId ? items.get(itemId) : undefined;
  if (itemId && !known) throw new Failure(404, 'not_found');
  if (!itemId && items.size >= MAX[resource]) throw new Failure(409, 'conflict');
  const item = { ...known, ...body, id: known?.id ?? randomUUID() };
  const name = String(item.name ?? '').trim();
  const valid = resource === 'zones' ? isPoint(item.center) && item.radiusMeters >= 100 && item.radiusMeters <= 5000 : item.fromStopId && item.toStopId && item.days?.length && item.between?.length === 2;
  if (!name || name.length > 60 || !valid) throw new Failure(400, 'bad_request');
  if (resource === 'commutes' && item.routeIds?.length > 200) throw new Failure(400, 'bad_request');
  items.set(item.id, item);
  return item;
}

export function removeItem(boards: Boards, resource: 'zones' | 'commutes', itemId: string) {
  if (!boards[resource].delete(itemId)) throw new Failure(404, 'not_found');
  boards.rules.delete(itemId);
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
  if (!Array.isArray(body.widgets)) throw new Failure(400, 'bad_request');
  if (body.widgets.length > MAX.widgets) throw new Failure(409, 'conflict');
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
  if (asked === null) throw new Failure(400, 'bad_request');
  const length = now - asked;
  const from = Math.max(asked, now - AGGREGATE_DAYS * DAY);
  const whole = { from: asked, to: now, observedShare: (coverageOf(from, now, now).observedShare * (now - from)) / length };
  const followed = new Set(favorites.filter((item) => item.kind === 'route').map((item) => item.id));

  return dashboardOf(boards, favorites).map(({ id, type, params }): WidgetResult => {
    const answer = <T extends WidgetType>(type: T, sample: number, data: WidgetData[T] | null): ResultOf<T> => ({ id, type, coverage: whole, sample, data: sample < MIN_SAMPLE ? null : data });
    const ofRoute = (routeId: string) => passagesWhere((pattern) => (pattern.routeId === routeId ? 0 : null), from, now, now);
    // Who publishes no delays will never have figures about them.
    const carrierId = params.routeId ? routeById.get(params.routeId)?.carrierId : platforms.get(platformIdsOf(params.stopId ?? '')[0])?.carrierId;
    const delays = !carrierId || carrierById.get(carrierId)!.capabilities.delays;
    if (!delays) return { id, type, available: false, coverage: whole, sample: 0, data: null };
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
        return answer(type, own.length, { onTimeShare: onTimeShare(own), networkOnTimeShare: 0.77, days });
      }
      case 'routeByHour': {
        const own = ofRoute(params.routeId);
        return answer(type, own.length, {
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
        return answer(type, list.length, { medianDelay: quantile(delays, 0.5), p90Delay: quantile(delays, 0.9), onTimeShare: onTimeShare(list), routes: routeDelays(list) });
      }
      case 'commute': {
        const commute = boards.commutes.get(params.commuteId);
        if (!commute) return { ...answer(type, 0, null), coverage: null };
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
        return answer(type, list.length, {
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
        if (!saved) return { ...answer(type, 0, null), coverage: null };
        const zone = roundZone({ ...saved, from: asked, to: now }, now);
        const list = passagesWhere((pattern) => (isEstimated(pattern) ? null : entryOffset(pattern, zone)), from, now, now);
        return answer(type, publish(list.length) ?? 0, { zone, carriers: recordedCarriers, passages: publish(list.length), medianDelay: quantile(delaysOf(list), 0.5), hours: hourCounts(list, from, now, now), days: dayCounts(list, from, now, now) });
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
        return answer(type, hours.reduce((sum, item) => sum + item.reports, 0), { hours });
      }
      case 'disruptions': {
        const list = passagesWhere((pattern) => (followed.has(pattern.routeId) ? 0 : null), from, now, now);
        const rows = [...followed]
          .filter((routeId) => routeById.has(routeId))
          .map((routeId) => ({ routeId, cancelled: list.filter((item) => item.routeId === routeId && item.cancelled).length, alerts: hash(routeId) % 3 }));
        const data = { cancelled: rows.reduce((sum, row) => sum + row.cancelled, 0), alerts: rows.reduce((sum, row) => sum + row.alerts, 0), routes: rows };
        // An alert in force is shown whatever the sample.
        return data.alerts > 0 ? { ...answer(type, list.length, data), data } : answer(type, list.length, data);
      }
      default:
        // Counted, not estimated: no threshold.
        return { id, type, coverage: null, sample: points / 5, data: { reports: points / 5, confirmed: Math.floor(points / 10), confirmations: Math.floor(points / 15), points } };
    }
  });
}

export async function boardRoutes(call: Call): Promise<Answer | undefined> {
  const { request, params } = call;
  const { method } = request;
  const [, resource, section, item, more] = call.path;
  if (resource !== 'me') return undefined;
  if (more === 'alert') return undefined;
  if (section === 'zones' || section === 'commutes') {
    const { boards } = requireAccount(request);
    if (method === 'GET') return { json: { items: [...boards[section].values()] } };
    if (method === 'POST') return { status: 201, json: saveItem(boards, section, null, await jsonOf(request)) };
    if (method === 'PATCH') return { json: saveItem(boards, section, item, await jsonOf(request)) };
    if (method === 'DELETE') {
      removeItem(boards, section, item);
      return { status: 204 };
    }
  }
  if (section === 'dashboard' && !more) {
    const { boards, favorites, points } = requireAccount(request);
    const known = [...favorites.values()];
    if (item === 'data') return { json: { feedTime: feedTime(), demo: true, widgets: dashboardData(boards, known, points, params.get('period') ?? '30d', now()) } };
    return { json: { widgets: method === 'PUT' ? saveDashboard(boards, await jsonOf(request)) : dashboardOf(boards, known) } };
  }
  return undefined;
}
