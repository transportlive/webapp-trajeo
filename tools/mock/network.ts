import { createECDH } from 'node:crypto';
import type { Departure } from '../../src/models/departure.ts';
import { alertIn, alerts } from './alerts.ts';
import { namesIn } from './translations.ts';
import type { Stop } from '../../src/models/stop.ts';
import type { Filter } from './filter.ts';
import type { Answer, Call } from './http.ts';
import { Failure, fold, inside, jsonOf, pageOf, parseBbox, parseRoutes } from './http.ts';
import { vehicleDetail, vehiclesAt } from './live.ts';
import { plan } from './planner.ts';
import { PHOTOS, TERMS, TRAFFIC, V11, feedTime, now, MAIL } from './settings.ts';
import { SILENT, carriers } from './carriers.ts';
import { patterns, platformIdsOf, platforms, routeById, routes, stations, stopById, version } from './data.ts';
import { accepts, filterOf, readFilter } from './filter.ts';
import { hasTrips, isEstimated, tripsBetween, vehicleOf } from './simulation.ts';

/** `stop` and `station` pick the type of stop, the others what serves it. */
function acceptsStop({ carriers: wanted, kinds }: Filter, stop: Stop): boolean {
  const types = ['stop', 'station'].filter((type) => kinds?.has(type));
  const served = [...(kinds ?? [])].filter((kind) => kind !== 'stop' && kind !== 'station');
  return (!wanted || wanted.has(stop.carrierId!)) && (types.length === 0 || types.includes(stop.kind)) && (served.length === 0 || stop.kinds!.some((kind) => served.includes(kind)));
}

export function departuresOf(stopId: string, limit: number): Departure[] {
  const ids = new Set(platformIdsOf(stopId));
  if (ids.size === 0) throw new Failure(404, 'not_found');
  const time = now();
  const found: Departure[] = [];
  for (const pattern of patterns) {
    const at = pattern.stops.findIndex((stop) => ids.has(stop.id));
    if (at < 0 || at === pattern.stops.length - 1) continue;
    for (const trip of tripsBetween(pattern, time, time + 7200)) {
      const scheduled = trip.start + pattern.stops[at].offset;
      const vehicle = vehicleOf(trip, time);
      const delay = vehicle ? vehicle.delay : null;
      const silent = pattern.carrierId === SILENT;
      // Without a delay there may still be a waiting time, from the operator.
      const announced = !silent && !hasTrips(pattern) && scheduled < time + 1200 ? scheduled + (trip.handle % 4) * 30 : null;
      const expected = delay === null ? announced : scheduled + delay;
      if ((expected ?? scheduled) < time - 30) continue;
      found.push({
        carrierId: pattern.carrierId,
        routeId: pattern.routeId,
        tripId: hasTrips(pattern) ? trip.tripId : null,
        headsign: pattern.headsign,
        scheduled,
        expected,
        cancelled: trip.cancelled,
        live: vehicle !== null,
        vehicleHandle: hasTrips(pattern) ? (vehicle?.handle ?? null) : null,
        platform: platforms.get(pattern.stops[at].id)!.platform,
        source: expected === null ? 'timetable' : hasTrips(pattern) && !isEstimated(pattern) ? 'computed' : 'operator',
        stopId: pattern.stops[at].id,
      });
    }
  }
  return found.sort((a, b) => (a.expected ?? a.scheduled) - (b.expected ?? b.scheduled)).slice(0, limit);
}

/** A public key made at each start; nobody has kept the private one, and nothing is sent. */
const WEB_PUSH_KEY = createECDH('prime256v1').generateKeys('base64url');

export async function networkRoutes(call: Call): Promise<Answer | undefined> {
  const { request, key, params } = call;
  const [, resource, id, action] = call.path;
  const language = params.get('lang') ?? 'fr';
  switch (key) {
    case 'GET /v1/config':
      return {
        json: {
          serverTime: now(),
          feedMode: 'replay',
          photosEnabled: PHOTOS,
          trafficEnabled: V11 ? TRAFFIC !== 'none' : undefined,
          mailEnabled: V11 ? MAIL : undefined,
          history: { retentionDays: 30, stepSeconds: 30, delayMinutes: 0 },
          termsVersion: TERMS,
          photoLicenseVersion: TERMS,
          minimumAge: 13,
          mapStyleUrl: null,
          webPushKey: V11 ? WEB_PUSH_KEY : undefined,
          attribution: { text: 'Source: LETEC – Open Data – 2026-12-22', url: 'https://creativecommons.org/licenses/by/4.0/', license: 'CC BY 4.0', datasetDate: '2026-12-22' },
          // The samples are recorded: nothing is read again.
          refresh: V11 ? carriers.filter(({ capabilities }) => capabilities.positions === 'measured').map(({ id }) => ({ carrierId: id, positionsSeconds: null })) : undefined,
          map: V11 ? { bounds: [2.5, 49.45, 6.41, 51.52] } : undefined,
          attributions: V11
            ? [
                ...carriers.map(({ id, attribution }) => ({ id: `network:${id}`, ...attribution })),
                {
                  id: 'addresses',
                  text: 'Adresses : BeSt Address, SPF BOSA et Service public de Wallonie (ICAR), CC BY 4.0, données modifiées',
                  url: 'https://creativecommons.org/licenses/by/4.0/',
                  license: 'CC BY 4.0',
                  datasetDate: '2026-12-01',
                },
              ]
            : undefined,
          timetable: { version: version, from: '2026-12-01', to: '2027-01-31' },
        },
      };
    case 'GET /v1/routes': {
      const filter = readFilter(params);
      const items = V11 ? routes.filter((route) => accepts(filter, route)) : routes.map((route) => ({ ...route, kind: undefined, carrierId: undefined, area: undefined }));
      return { json: { version, items }, etag: `"${version}-${items.length}${V11 ? '-kind' : ''}"` };
    }
    case 'GET /v1/vehicles':
      return { json: { feedTime: feedTime(), items: vehiclesAt(now(), parseBbox(params.get('bbox')), parseRoutes(params.get('routes')), readFilter(params)).map((vehicle) => ({ ...vehicle, routeIndex: undefined, body: undefined })) } };
    case 'GET /v1/shapes':
      return { json: { items: parseRoutes(params.get('routes')) ? [...parseRoutes(params.get('routes'))!].filter((id) => routeById.has(id)).map((id) => ({ routeId: id, shapes: patterns.filter((pattern) => pattern.routeId === id && pattern.shape).map((pattern) => pattern.shape) })) : [] } };
    case 'GET /v1/stops': {
      const bbox = parseBbox(params.get('bbox'));
      if (!bbox) throw new Failure(400, 'bad_request');
      const filter = readFilter(params, ['stop', 'station']);
      const all = [...platforms.values(), ...stations.values()].filter((stop) => inside(bbox, stop) && acceptsStop(filter, stop));
      return { json: { items: all.slice(0, 500), truncated: all.length > 500 } };
    }
    case 'GET /v1/search': {
      const needle = fold(params.get('q') ?? '');
      const filter = readFilter(params);
      return {
        json: {
          routes: routes.filter((route) => accepts(filter, route) && fold(`${route.shortName} ${route.longName}`).includes(needle)).slice(0, 20),
          stops: [...stations.values()].filter((stop) => acceptsStop(filter, stop) && fold(stop.name).includes(needle)).sort((a, b) => a.name.length - b.name.length).slice(0, 20),
        },
      };
    }
    case 'GET /v1/names':
      return { json: { language, names: namesIn(language) }, etag: `"${version}-names-${language}"` };
    case 'GET /v1/alerts': {
      const state = params.get('state') ?? 'active';
      const [routeId, stopId] = [params.get('routeId'), params.get('stopId')];
      const { carriers: wanted } = readFilter(params);
      const items = alerts.filter(
        (alert) => (!wanted || wanted.has(alert.carrierId!)) && (state === 'all' || alert.active === (state === 'active')) && (!routeId || alert.routeIds.includes(routeId)) && (!stopId || alert.stopIds.some((item) => platformIdsOf(stopId).includes(item))),
      );
      return { json: { feedTime: feedTime(), ...pageOf(items.map((alert) => alertIn(alert, language)), params) } };
    }
    case 'GET /v1/disruptions': {
      const wanted = (params.get('routes') ?? '').split(',').filter(Boolean);
      if (!wanted.length || wanted.length > 50) throw new Failure(400, 'bad_request');
      const items = wanted
        .filter((routeId) => routeById.has(routeId))
        .map((routeId) => ({ routeId, alerts: alerts.filter((alert) => alert.active && alert.routeIds.includes(routeId)).length, cancelled: 0 }));
      return { json: { feedTime: feedTime(), items } };
    }
    case 'POST /v1/plan': {
      const body = await jsonOf(request);
      if (typeof body.from?.lat !== 'number' || typeof body.to?.lat !== 'number') throw new Failure(400, 'bad_request');
      const time = body.arriveBy ? (body.time ?? now()) - 5400 : (body.time ?? now());
      const itineraries = plan(body.from, body.to, time, body.maxWalkMeters ?? 1000, filterOf(body));
      return {
        json: {
          feedTime: feedTime(),
          walkingApproximate: true,
          ranking: body.arriveBy ? 'latestDeparture' : 'earliestArrival',
          itineraries: body.arriveBy ? itineraries.filter((item) => item.arrival <= body.time) : itineraries,
        },
      };
    }
  }
  if (resource === 'alerts' && request.method === 'GET') {
    const alert = alerts.find((item) => item.id === id);
    if (!alert) throw new Failure(404, 'not_found');
    return { json: alertIn(alert, language) };
  }
  if (resource === 'vehicles' && request.method === 'GET') return { json: vehicleDetail(Number(id)) };
  if (resource === 'routes' && request.method === 'GET') {
    const route = routeById.get(id);
    if (!route) throw new Failure(404, 'not_found');
    return {
      json: {
        feedTime: feedTime(),
        route,
        directions: patterns.filter((pattern) => pattern.routeId === id).map((pattern) => ({
          directionId: pattern.dir,
          headsign: pattern.headsign,
          shape: pattern.shape,
          stops: pattern.stops.map((stop, sequence) => ({ ...platforms.get(stop.id)!, sequence })),
        })),
        alerts: alerts.filter((alert) => alert.active && alert.routeIds.includes(id)).map((alert) => alertIn(alert, language)),
        liveVehicles: vehiclesAt(now(), null, new Set([id])).length,
      },
    };
  }
  if (resource === 'stops' && action === 'departures') return { json: { feedTime: feedTime(), items: departuresOf(id, Number(params.get('limit') ?? 20)) } };
  if (resource === 'stops' && request.method === 'GET') {
    const stop = stopById(id);
    if (!stop) throw new Failure(404, 'not_found');
    const ids = platformIdsOf(id);
    const serving = new Set(patterns.filter((pattern) => pattern.stops.some((item) => ids.includes(item.id))).map((pattern) => pattern.routeId));
    return {
      json: {
        feedTime: feedTime(),
        stop,
        platforms: stop.kind === 'station' ? ids.map((item) => platforms.get(item)) : [],
        routes: [...serving].map((item) => routeById.get(item)),
        alerts: alerts.filter((alert) => alert.active && alert.stopIds.some((item) => ids.includes(item))).map((alert) => alertIn(alert, language)),
      },
    };
  }
  return undefined;
}
