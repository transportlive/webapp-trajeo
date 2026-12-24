/**
 * Development server that speaks docs/api-contract.md of backend-bus
 * with made-up trips. MOCK_V11=0 makes it answer like a server that only knows the first version;
 * MOCK_FILM=general or none closes the films. Never part of the app: nothing under src/ imports it, and the app only
 * reaches it when EXPO_PUBLIC_API_URL points here (`npm run web:mock`).
 */
import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { WebSocket } from 'ws';
import { WebSocketServer } from 'ws';
import type { Alert, BusBody, Departure, Favorite, Itinerary, OwnPhoto, PlanLeg, Stop, User } from '../../src/api/types.ts';
import { distanceMeters } from '../../src/lib/geo.ts';
import type { Bbox } from '../../src/lib/geo.ts';
import type { LiveFrame, VehicleRecord } from '../../src/live/frame.ts';
import { encodeFrame, encodeHistory } from './frames.ts';
import type { Pattern, Trip } from './simulation.ts';
import type { Boards } from './v11.ts';
import { Refusal, dashboardData, dashboardOf, emptyBoards, geocode, isRecorded, readZone, removeItem, reverseGeocode, saveDashboard, saveItem, zoneHistory } from './v11.ts';
import {
  REFRESH_SECONDS,
  delayOf,
  fixture,
  nextStopsOf,
  patterns,
  platformIdsOf,
  platforms,
  routeById,
  routes,
  stations,
  tripsAt,
  tripsBetween,
  vehicleOf,
} from './simulation.ts';

const PORT = Number(process.env.PORT ?? 8090);
const PHOTOS = process.env.MOCK_PHOTOS !== '0';
const TERMS = '2026-12';
const V11 = process.env.MOCK_V11 !== '0';
/** Who can be watched in the past: `all`, `general` (no zone film) or `none`. */
const FILM = process.env.MOCK_FILM ?? 'all';
const HISTORY_SECONDS = 30 * 86_400;

const now = () => Math.floor(Date.now() / 1000);
const feedTime = () => Math.floor(now() / REFRESH_SECONDS) * REFRESH_SECONDS;

class Failure extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

// --- State, lost when the server stops -----------------------------------

const LEVELS: [string, number][] = [['passenger', 0], ['regular', 40], ['landmark', 150], ['connector', 400], ['lookout', 1000]];

interface Account {
  user: User;
  salt: Buffer;
  password: Buffer;
  favorites: Map<string, Favorite>;
  points: number;
  boards: Boards;
}
const accounts = new Map<string, Account>();
const accessTokens = new Map<string, { account: Account; until: number }>();
const refreshTokens = new Map<string, Account>();
const crowding = new Map<number, { level: 0 | 1 | 2 | 3; reports: number; updatedAt: number; fullToConfirm: boolean }>();
const bodies = new Map<number, { value: BusBody; reports: number }>();
const photos = new Map<string, OwnPhoto & { owner: string; sentAt: number; bytes: Buffer; type: string }>();
const notices = new Map<string, { noticeId: string; photoId: string; status: 'open' | 'decided'; receivedAt: number }>();

const hashPassword = (password: string, salt: Buffer) => scryptSync(password, salt, 32);

function openSession(account: Account) {
  const accessToken = randomBytes(24).toString('base64url');
  const refreshToken = randomBytes(24).toString('base64url');
  accessTokens.set(accessToken, { account, until: now() + 900 });
  refreshTokens.set(refreshToken, account);
  return { accessToken, refreshToken, expiresIn: 900, user: account.user };
}

function endSessions(account: Account) {
  for (const [token, session] of accessTokens) if (session.account === account) accessTokens.delete(token);
  for (const [token, owner] of refreshTokens) if (owner === account) refreshTokens.delete(token);
}

/** 403, not 401: the session itself is still good. */
function checkPassword(account: Account, body: { currentPassword?: unknown }) {
  if (!timingSafeEqual(account.password, hashPassword(String(body.currentPassword), account.salt))) throw new Failure(403, 'invalid_credentials');
}

function accountOf(request: IncomingMessage): Account | null {
  const token = request.headers.authorization?.replace('Bearer ', '');
  const session = token ? accessTokens.get(token) : undefined;
  return session && session.until > now() ? session.account : null;
}
function requireAccount(request: IncomingMessage): Account {
  const account = accountOf(request);
  if (!account) throw new Failure(401, 'unauthorized');
  return account;
}

// --- Live data --------------------------------------------------------------

const inside = ([west, south, east, north]: Bbox, { lat, lon }: { lat: number; lon: number }) => lon >= west && lon <= east && lat >= south && lat <= north;

function vehiclesAt(time: number, bbox: Bbox | null, wanted: Set<string> | null) {
  return tripsAt(time).flatMap((trip) => {
    if (wanted && !wanted.has(trip.pattern.routeId)) return [];
    const vehicle = vehicleOf(trip, time);
    if (!vehicle || (bbox && !inside(bbox, vehicle))) return [];
    return [{ ...vehicle, body: bodies.get(vehicle.handle)?.value ?? vehicle.body, crowding: crowding.get(vehicle.handle)?.level ?? vehicle.crowding }];
  });
}

const toRecord = (vehicle: ReturnType<typeof vehiclesAt>[number]): VehicleRecord => (V11 ? vehicle : { ...vehicle, body: 'unknown' });

interface Client {
  bbox: Bbox;
  routes: Set<string> | null;
  sent: Map<number, string>;
}
const clients = new Map<WebSocket, Client>();

function sendFrame(socket: WebSocket, client: Client, kind: LiveFrame['kind']) {
  const vehicles = vehiclesAt(now(), client.bbox, client.routes).map(toRecord);
  const present = new Set(vehicles.map((vehicle) => vehicle.handle));
  const changed = vehicles.filter((vehicle) => {
    const signature = `${vehicle.body}/${vehicle.positionTime}/${vehicle.crowding}/${vehicle.stale}`;
    if (kind === 'delta' && client.sent.get(vehicle.handle) === signature) return false;
    client.sent.set(vehicle.handle, signature);
    return true;
  });
  const removed = kind === 'delta' ? [...client.sent.keys()].filter((handle) => !present.has(handle)) : [];
  for (const handle of [...client.sent.keys()]) if (!present.has(handle)) client.sent.delete(handle);
  socket.send(encodeFrame({ kind, feedTime: feedTime(), vehicles: changed, removed }));
}

function vehicleDetail(handle: number) {
  const time = now();
  const trip = tripsAt(time).find((item) => item.handle === handle);
  const vehicle = trip && vehicleOf(trip, time);
  if (!trip || !vehicle) throw new Failure(404, 'not_found');
  return {
    ...vehicle,
    routeIndex: undefined,
    body: V11 ? (bodies.get(handle) ?? { value: vehicle.body, reports: vehicle.body === 'unknown' ? 0 : 2 }) : undefined,
    kind: V11 ? routeById.get(trip.pattern.routeId)!.kind : undefined,
    crowding: crowding.get(handle) ?? { level: 0, reports: 0, updatedAt: null, mixed: false, fullToConfirm: false },
    directionId: trip.pattern.dir,
    startDate: new Date(trip.start * 1000).toISOString().slice(0, 10),
    nextStops: nextStopsOf(trip, time),
    shape: trip.pattern.shape,
    feedTime: feedTime(),
  };
}

function departuresOf(stopId: string, limit: number): Departure[] {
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
      const expected = delay === null ? null : scheduled + delay;
      if ((expected ?? scheduled) < time - 30) continue;
      found.push({
        routeId: pattern.routeId,
        tripId: trip.tripId,
        headsign: pattern.headsign,
        scheduled,
        expected,
        cancelled: trip.cancelled,
        live: vehicle !== null,
        vehicleHandle: vehicle?.handle ?? null,
        stopId: pattern.stops[at].id,
      });
    }
  }
  return found.sort((a, b) => (a.expected ?? a.scheduled) - (b.expected ?? b.scheduled)).slice(0, limit);
}

// --- Alerts -----------------------------------------------------------------

const alerts: Alert[] = patterns.flatMap((pattern, i) => {
  if (i % 2) return [];
  const day = Math.floor(now() / 86_400) * 86_400;
  const upcoming = i % 6 === 0;
  const stop = platforms.get(pattern.stops[2].id)!;
  return [
    {
      id: `mock-alert-${i}`,
      header: i % 4 === 0 ? `Travaux : arrêt ${stop.name} non desservi` : `Déviation, ligne ${routeById.get(pattern.routeId)!.shortName}`,
      description: `Exemple de développement.\nL'arrêt ${stop.name} est reporté à l'arrêt suivant pendant les travaux.`,
      url: null,
      cause: 10,
      effect: i % 4 === 0 ? 1 : 4,
      active: !upcoming,
      periods: [upcoming ? { start: day + 3 * 86_400, end: day + 10 * 86_400 } : { start: day - 86_400, end: i % 8 === 2 ? null : day + 5 * 86_400 }],
      routeIds: [pattern.routeId],
      stopIds: i % 4 === 0 ? [stop.id] : [],
      tripIds: [],
    },
  ];
});

// --- Itineraries ------------------------------------------------------------

const WALK_SPEED = 1.2;
const DETOUR = 1.3;

interface Place {
  lat: number;
  lon: number;
  name?: string | null;
}

const placeOf = (stop: Stop) => ({ name: stop.name, stopId: stop.id, lat: stop.lat, lon: stop.lon });
const walkSeconds = (a: Place, b: Place) => Math.ceil((distanceMeters(a.lat, a.lon, b.lat, b.lon) * DETOUR) / WALK_SPEED);

function busLeg(trip: Trip, from: number, to: number): PlanLeg {
  const { pattern } = trip;
  const delay = vehicleOf(trip, now()) ? delayOf(trip, now()) : null;
  const time = (index: number) => trip.start + pattern.stops[index].offset;
  return {
    mode: 'bus',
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

function plan(from: Place, to: Place, time: number, maxWalk: number): Itinerary[] {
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
  const push = (legs: PlanLeg[]) =>
    found.push({
      departure: legs[0].departure,
      arrival: legs[legs.length - 1].arrival,
      transfers: legs.filter((leg) => leg.mode === 'bus').length - 1,
      walkMeters: Math.round(legs.filter((leg) => leg.mode === 'walk').reduce((sum, leg) => sum + (leg.arrival - leg.departure) * WALK_SPEED, 0)),
      legs,
    });
  const starts = patterns.map((pattern) => ({ pattern, index: closest(pattern, from) })).filter((item) => item.index >= 0);
  const ends = patterns.map((pattern) => ({ pattern, index: closest(pattern, to) })).filter((item) => item.index >= 0);
  for (const start of starts) {
    const board = platforms.get(start.pattern.stops[start.index].id)!;
    const first = nextTrip(start.pattern, start.index, time + walkSeconds(from, board));
    if (!first) continue;
    for (const end of ends) {
      const exit = platforms.get(end.pattern.stops[end.index].id)!;
      if (end.pattern === start.pattern) {
        if (end.index <= start.index) continue;
        const bus = busLeg(first, start.index, end.index);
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
      const one = busLeg(first, start.index, change.a);
      const boarding = placeOf(platforms.get(end.pattern.stops[change.b].id)!);
      const walk = walkLeg(one.to, boarding, one.arrival);
      const second = nextTrip(end.pattern, change.b, walk.arrival + 60);
      if (!second) continue;
      const two = busLeg(second, change.b, end.index);
      push([walkLeg(from, one.from, one.departure - walkSeconds(from, board)), one, walk, two, walkLeg(placeOf(exit), to, two.arrival)]);
    }
  }
  return found.sort((a, b) => a.arrival - b.arrival || a.transfers - b.transfers).slice(0, 5);
}

// --- HTTP -------------------------------------------------------------------

const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const parseBbox = (text: string | null): Bbox | null => {
  if (!text) return null;
  const values = text.split(',').map(Number);
  if (values.length !== 4 || values.some(Number.isNaN)) throw new Failure(400, 'bad_request');
  return values as Bbox;
};
const parseRoutes = (text: string | null) => (text ? new Set(text.split(',')) : null);

function pageOf<T>(items: T[], params: URLSearchParams) {
  const start = Number(params.get('cursor') ?? 0);
  const limit = Math.min(200, Number(params.get('limit') ?? 50));
  return { items: items.slice(start, start + limit), nextCursor: start + limit < items.length ? String(start + limit) : null };
}

async function bodyOf(request: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 12_000_000) throw new Failure(413, 'payload_too_large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
const jsonOf = async (request: IncomingMessage): Promise<any> => {
  try {
    return JSON.parse((await bodyOf(request)).toString() || '{}');
  } catch (error) {
    if (error instanceof Failure) throw error;
    throw new Failure(400, 'bad_request');
  }
};

const publicPhoto = ({ id, routeId, vehicleModel, month, credit, url, thumbUrl }: OwnPhoto) => ({ id, routeId, vehicleModel, month, credit, url, thumbUrl });
/** Stands in for the moderator, so that every state can be seen in development. */
function moderate() {
  for (const photo of photos.values()) if (photo.status === 'pending' && now() - photo.sentAt > 20) photo.status = 'approved';
}

type Answer = { status?: number; json?: unknown; bytes?: Uint8Array; type?: string; etag?: string };

/** Frames of the recorded moments only. The type of the bus is left out, like its speed. */
function recording(from: number, to: number, step: number, at: (time: number) => ReturnType<typeof vehiclesAt>): Answer {
  const frames: LiveFrame[] = [];
  for (let time = Math.ceil(from / step) * step; time <= to; time += step) {
    if (!isRecorded(time, now())) continue;
    const vehicles = at(time).map((vehicle) => ({ ...vehicle, 
      handle: (vehicle.handle ^ from) >>> 0,
      // As coarse as the real recording: about 100 m, 30 degrees, one minute.
      lat: Math.round(vehicle.lat * 1000) / 1000,
      lon: Math.round(vehicle.lon * 1000) / 1000,
      bearing: vehicle.bearing === null ? null : (Math.round(vehicle.bearing / 30) * 30) % 360,
      delay: vehicle.delay === null ? null : Math.round(vehicle.delay / 60) * 60,
      positionTime: time,
      atStop: false,
      speedKmh: null,
      crowding: 0 as const,
      body: 'unknown' as const,
    }));
    frames.push({ kind: 'snapshot', feedTime: time, removed: [], vehicles });
  }
  return { bytes: new Uint8Array(encodeHistory(frames)), type: 'application/octet-stream' };
}

/** Undefined when the request is not one of version 1.1. */
async function handleV11(request: IncomingMessage, url: URL): Promise<Answer | undefined> {
  const [, first, second, third, fourth] = url.pathname.split('/').slice(1).map(decodeURIComponent);
  const { method } = request;
  const name = `${method} ${url.pathname}`;
  if (name === 'POST /v1/geocode') return { json: geocode(await jsonOf(request)) };
  if (name === 'POST /v1/geocode/reverse') return { json: reverseGeocode(await jsonOf(request)) };
  if (name === 'POST /v1/history/zone') return { json: zoneHistory(readZone(await jsonOf(request), now(), HISTORY_SECONDS), now()) };
  if (name === 'POST /v1/history/zone/frames') {
    if (FILM !== 'all') throw new Failure(404, 'not_found');
    const zone = readZone(await jsonOf(request), now(), HISTORY_SECONDS, 1800);
    const inZone = (vehicle: { lat: number; lon: number }) => distanceMeters(zone.center.lat, zone.center.lon, vehicle.lat, vehicle.lon) <= zone.radiusMeters;
    return recording(zone.from, zone.to, 30, (time) => vehiclesAt(time, null, zone.routes?.length ? new Set(zone.routes) : null).filter(inZone));
  }
  if (name === 'POST /v1/reports/body') {
    const { body, vehicle, account } = await readReport(request);
    if (!['standard', 'articulated', 'midi'].includes(body.body)) throw new Failure(400, 'bad_request');
    const next = { value: body.body as BusBody, reports: (bodies.get(vehicle.handle)?.reports ?? 0) + 1 };
    bodies.set(vehicle.handle, next);
    if (account) account.points += 5;
    return { json: { vehicleHandle: vehicle.handle, body: next, positionChecked: typeof body.lat === 'number' } };
  }
  if (first !== 'me') return undefined;
  if (second === 'zones' || second === 'commutes') {
    const { boards } = requireAccount(request);
    if (method === 'GET') return { json: { items: [...boards[second].values()] } };
    if (method === 'POST') return { status: 201, json: saveItem(boards, second, null, await jsonOf(request)) };
    if (method === 'PATCH') return { json: saveItem(boards, second, third, await jsonOf(request)) };
    if (method === 'DELETE') {
      removeItem(boards, second, third);
      return { status: 204 };
    }
  }
  if (second === 'dashboard' && !fourth) {
    const { boards, favorites, points } = requireAccount(request);
    const known = [...favorites.values()];
    if (third === 'data') return { json: { feedTime: feedTime(), demo: true, widgets: dashboardData(boards, known, points, url.searchParams.get('period') ?? '30d', now()) } };
    return { json: { widgets: method === 'PUT' ? saveDashboard(boards, await jsonOf(request)) : dashboardOf(boards, known) } };
  }
  return undefined;
}

/** What both kinds of report share: who sends it, about which vehicle, from where. */
async function readReport(request: IncomingMessage) {
  const body = await jsonOf(request);
  const account = accountOf(request);
  if (!account && !request.headers['x-device-id']) throw new Failure(401, 'unauthorized');
  const trip = tripsAt(now()).find((item) => item.handle === body.vehicleHandle);
  const vehicle = trip && vehicleOf(trip, now());
  if (!vehicle) throw new Failure(404, 'no_vehicle');
  if (typeof body.lat === 'number' && distanceMeters(body.lat, body.lon, vehicle.lat, vehicle.lon) > 500) throw new Failure(403, 'too_far');
  return { body, account, vehicle };
}

async function handle(request: IncomingMessage, url: URL): Promise<Answer> {
  const { searchParams: params } = url;
  const path = url.pathname.split('/').slice(1).map(decodeURIComponent);
  const key = `${request.method} /${path.join('/')}`;
  if (key === 'GET /healthz' || key === 'GET /readyz') return { json: { status: 'ok' } };
  const [, resource, id, action] = path;
  const added = V11 ? await handleV11(request, url) : undefined;
  if (added) return added;

  switch (key) {
    case 'GET /v1/config':
      return {
        json: {
          serverTime: now(),
          feedMode: 'replay',
          photosEnabled: PHOTOS,
          history: { retentionDays: 30, stepSeconds: 30, delayMinutes: 0 },
          termsVersion: TERMS,
          photoLicenseVersion: TERMS,
          minimumAge: 13,
          mapStyleUrl: null,
          attribution: { text: 'Source: LETEC – Open Data – 2026-12-22', url: 'https://creativecommons.org/licenses/by/4.0/', license: 'CC BY 4.0', datasetDate: '2026-12-22' },
          attributions: V11
            ? [
                {
                  id: 'addresses',
                  text: 'Adresses : BeSt Address, SPF BOSA et Service public de Wallonie (ICAR), CC BY 4.0, données modifiées',
                  url: 'https://creativecommons.org/licenses/by/4.0/',
                  license: 'CC BY 4.0',
                  datasetDate: '2026-12-01',
                },
              ]
            : undefined,
          timetable: { version: fixture.version, from: '2026-12-01', to: '2027-01-31' },
        },
      };
    case 'GET /v1/routes':
      return { json: { version: fixture.version, items: V11 ? routes : routes.map((route) => ({ ...route, kind: undefined })) }, etag: `"${fixture.version}${V11 ? '-kind' : ''}"` };
    case 'GET /v1/vehicles':
      return { json: { feedTime: feedTime(), items: vehiclesAt(now(), parseBbox(params.get('bbox')), parseRoutes(params.get('routes'))).map((vehicle) => ({ ...vehicle, routeIndex: undefined, body: undefined })) } };
    case 'GET /v1/stops': {
      const bbox = parseBbox(params.get('bbox'));
      if (!bbox) throw new Failure(400, 'bad_request');
      const kinds = params.get('kinds')?.split(',') ?? ['stop', 'station'];
      const all = [...(kinds.includes('stop') ? platforms.values() : []), ...(kinds.includes('station') ? stations.values() : [])].filter((stop) => inside(bbox, stop));
      return { json: { items: all.slice(0, 500), truncated: all.length > 500 } };
    }
    case 'GET /v1/search': {
      const needle = fold(params.get('q') ?? '');
      return {
        json: {
          routes: routes.filter((route) => fold(`${route.shortName} ${route.longName}`).includes(needle)).slice(0, 20),
          stops: [...stations.values()].filter((stop) => fold(stop.name).includes(needle)).slice(0, 20),
        },
      };
    }
    case 'GET /v1/alerts': {
      const state = params.get('state') ?? 'active';
      const [routeId, stopId] = [params.get('routeId'), params.get('stopId')];
      const items = alerts.filter(
        (alert) => (state === 'all' || alert.active === (state === 'active')) && (!routeId || alert.routeIds.includes(routeId)) && (!stopId || alert.stopIds.some((item) => platformIdsOf(stopId).includes(item))),
      );
      return { json: { feedTime: feedTime(), ...pageOf(items, params) } };
    }
    case 'GET /v1/history/range':
      return { json: { from: feedTime() - HISTORY_SECONDS, to: feedTime() - 60, stepSeconds: 30, demo: V11 ? true : undefined, film: V11 ? FILM : undefined } };
    case 'GET /v1/history': {
      if (FILM === 'none') throw new Failure(404, 'not_found');
      const [from, to] = [Number(params.get('from')), Number(params.get('to'))];
      if (!from || !to || to < from || to - from > 1800) throw new Failure(400, 'bad_request');
      return recording(from, to, Math.max(30, Number(params.get('step') ?? 30)), (time) => vehiclesAt(time, parseBbox(params.get('bbox')), parseRoutes(params.get('routes'))));
    }
    case 'POST /v1/plan': {
      const body = await jsonOf(request);
      if (typeof body.from?.lat !== 'number' || typeof body.to?.lat !== 'number') throw new Failure(400, 'bad_request');
      const time = body.arriveBy ? (body.time ?? now()) - 5400 : (body.time ?? now());
      const itineraries = plan(body.from, body.to, time, body.maxWalkMeters ?? 1000);
      return {
        json: {
          feedTime: feedTime(),
          walkingApproximate: true,
          ranking: body.arriveBy ? 'latestDeparture' : 'earliestArrival',
          itineraries: body.arriveBy ? itineraries.filter((item) => item.arrival <= body.time) : itineraries,
        },
      };
    }
    case 'POST /v1/auth/register': {
      const body = await jsonOf(request);
      if (!body.termsVersion) throw new Failure(400, 'terms_required');
      if (String(body.password ?? '').length < 10) throw new Failure(400, 'weak_password');
      if (Date.now() - Date.parse(body.birthDate) < 13 * 365.25 * 86_400_000) throw new Failure(403, 'underage');
      if (accounts.has(body.email)) throw new Failure(409, 'email_taken');
      const salt = randomBytes(16);
      const user: User = { id: randomUUID(), email: body.email, displayName: body.displayName, role: 'user', createdAt: now(), termsVersion: body.termsVersion, gamification: true };
      const account: Account = { user, salt, password: hashPassword(body.password, salt), favorites: new Map(), points: 0, boards: emptyBoards() };
      accounts.set(body.email, account);
      return { status: 201, json: openSession(account) };
    }
    case 'POST /v1/auth/login': {
      const body = await jsonOf(request);
      const account = accounts.get(body.email);
      if (!account || !timingSafeEqual(account.password, hashPassword(String(body.password), account.salt))) throw new Failure(401, 'invalid_credentials');
      return { json: openSession(account) };
    }
    case 'POST /v1/auth/refresh': {
      const { refreshToken } = await jsonOf(request);
      const account = refreshTokens.get(refreshToken);
      if (!account) throw new Failure(401, 'unauthorized');
      refreshTokens.delete(refreshToken);
      return { json: openSession(account) };
    }
    case 'POST /v1/auth/logout':
      refreshTokens.delete((await jsonOf(request)).refreshToken);
      return { status: 204 };
    case 'GET /v1/me':
      return { json: requireAccount(request).user };
    case 'PATCH /v1/me': {
      const account = requireAccount(request);
      const body = await jsonOf(request);
      if (body.newPassword !== undefined || body.email !== undefined) checkPassword(account, body);
      if (body.newPassword !== undefined && String(body.newPassword).length < 10) throw new Failure(400, 'weak_password');
      if (body.email !== undefined && body.email !== account.user.email) {
        if (accounts.has(body.email)) throw new Failure(409, 'email_taken');
        accounts.delete(account.user.email);
        account.user.email = body.email;
        accounts.set(body.email, account);
      }
      if (body.displayName !== undefined) account.user.displayName = body.displayName;
      if (body.gamification !== undefined) account.user.gamification = body.gamification;
      if (body.newPassword === undefined) return { json: account.user };
      account.password = hashPassword(body.newPassword, account.salt);
      endSessions(account);
      return { json: { ...account.user, session: openSession(account) } };
    }
    case 'DELETE /v1/me': {
      const account = requireAccount(request);
      checkPassword(account, await jsonOf(request));
      accounts.delete(account.user.email);
      endSessions(account);
      return { status: 204 };
    }
    case 'GET /v1/me/export': {
      const { user, favorites } = requireAccount(request);
      return { json: { user, favorites: [...favorites.values()] } };
    }
    case 'GET /v1/me/progress': {
      const { points } = requireAccount(request);
      const next = LEVELS.findIndex(([, from]) => from > points);
      const [level] = LEVELS[next === -1 ? LEVELS.length - 1 : next - 1];
      return { json: { points, level, nextLevelAt: LEVELS[next]?.[1] ?? null, badges: points ? ['first_help'] : [] } };
    }
    case 'GET /v1/me/favorites':
      return { json: { items: [...requireAccount(request).favorites.values()] } };
    case 'GET /v1/me/photos': {
      const { user } = requireAccount(request);
      moderate();
      return { json: { items: [...photos.values()].filter((photo) => photo.owner === user.id).map((photo) => ({ ...publicPhoto(photo), status: photo.status, reason: photo.reason })), nextCursor: null } };
    }
    case 'POST /v1/me/devices':
    case 'DELETE /v1/me/devices':
      requireAccount(request);
      return { status: 204 };
    case 'POST /v1/reports/crowding': {
      const { body, account, vehicle } = await readReport(request);
      const known = crowding.get(vehicle.handle);
      const reports = (known?.reports ?? 0) + 1;
      // One report alone does not make a bus full.
      const fullToConfirm = body.level === 3 && reports < 2;
      const next = { level: fullToConfirm ? 2 : body.level, reports, updatedAt: now(), fullToConfirm };
      crowding.set(vehicle.handle, next);
      if (account) account.points += 5;
      return { json: { vehicleHandle: vehicle.handle, crowding: { ...next, mixed: known !== undefined && !known.fullToConfirm && known.level !== body.level }, positionChecked: typeof body.lat === 'number' } };
    }
    case 'GET /v1/tickets/options':
      return { json: { officialOnly: true, notice: 'Development data.', purchase: { website: 'https://www.letec.be', ios: null, android: null }, products: [], source: 'mock', sourceDate: '2026-12-22' } };
    case 'GET /v1/open/stats': {
      const all = vehiclesAt(now(), null, null);
      const measured = all.filter((vehicle) => vehicle.delay !== null);
      const count = (test: (delay: number) => boolean) => measured.filter((vehicle) => test(vehicle.delay!)).length;
      return {
        json: {
          feedTime: feedTime(),
          vehicles: all.length,
          measured: measured.length,
          onTime: count((delay) => delay >= -60 && delay < 180),
          late: count((delay) => delay >= 180),
          early: count((delay) => delay < -60),
          onTimeDefinitionSeconds: 180,
          cancelledTrips: tripsAt(now()).filter((trip) => trip.cancelled).length,
          activeRoutes: new Set(all.map((vehicle) => vehicle.routeId)).size,
        },
      };
    }
    case 'GET /v1/open/datasets':
      return { json: { items: [{ id: 'punctuality-2026-11', kind: 'punctuality', title: 'Ponctualité par ligne et par heure', period: '2026-11', format: 'CSV', bytes: 48_200, updatedAt: feedTime() - 40_000, url: '/v1/open/datasets/punctuality.csv', license: 'CC BY 4.0', attribution: 'Source: LETEC – Open Data – 2026-12-22', method: 'Exemple de développement.' }] } };
    case 'GET /v1/open/datasets/punctuality.csv':
      return { bytes: Buffer.from('route,hour,trips,on_time\n'), type: 'text/csv' };
    case 'GET /v1/openapi.json':
      return { json: { openapi: '3.1.0', info: { title: 'Mock', version: '1' }, paths: {} } };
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
        alerts: alerts.filter((alert) => alert.active && alert.routeIds.includes(id)),
        liveVehicles: vehiclesAt(now(), null, new Set([id])).length,
      },
    };
  }
  if (resource === 'stops' && action === 'departures') return { json: { feedTime: feedTime(), items: departuresOf(id, Number(params.get('limit') ?? 20)) } };
  if (resource === 'stops' && request.method === 'GET') {
    const stop = platforms.get(id) ?? stations.get(id);
    if (!stop) throw new Failure(404, 'not_found');
    const ids = platformIdsOf(id);
    const serving = new Set(patterns.filter((pattern) => pattern.stops.some((item) => ids.includes(item.id))).map((pattern) => pattern.routeId));
    return {
      json: {
        feedTime: feedTime(),
        stop,
        platforms: stop.kind === 'station' ? ids.map((item) => platforms.get(item)) : [],
        routes: [...serving].map((item) => routeById.get(item)),
        alerts: alerts.filter((alert) => alert.active && alert.stopIds.some((item) => ids.includes(item))),
      },
    };
  }
  if (resource === 'me' && id === 'favorites' && action) {
    const { favorites } = requireAccount(request);
    const itemId = path[4];
    if (request.method === 'DELETE') {
      favorites.delete(`${action}/${itemId}`);
      return { status: 204 };
    }
    if (request.method === 'PUT') {
      const { notify } = await jsonOf(request);
      const item: Favorite = { kind: action as Favorite['kind'], id: itemId, notify, createdAt: now() };
      favorites.set(`${action}/${itemId}`, item);
      return { json: item };
    }
  }
  if (resource === 'photos' && !PHOTOS) throw new Failure(403, 'feature_disabled');
  if (key === 'GET /v1/photos') {
    moderate();
    return { json: { items: [...photos.values()].filter((photo) => photo.status === 'approved' && photo.routeId === params.get('routeId')).map(publicPhoto), nextCursor: null } };
  }
  if (key === 'POST /v1/photos') {
    const { user } = requireAccount(request);
    const form = await new Response(new Uint8Array(await bodyOf(request)), { headers: { 'Content-Type': request.headers['content-type'] ?? '' } })
      .formData()
      // React Native's own FormData type has no `get`.
      .then((data) => data as unknown as { get: (name: string) => string | Blob | null });
    const image = form.get('image');
    if (!(image instanceof Blob) || !form.get('licenseVersion')) throw new Failure(400, 'bad_request');
    if (!image.type.startsWith('image/')) throw new Failure(415, 'unsupported_media');
    const photoId = randomUUID();
    photos.set(photoId, {
      id: photoId,
      routeId: String(form.get('routeId')),
      vehicleModel: form.get('vehicleModel') ? String(form.get('vehicleModel')) : null,
      month: new Date().toISOString().slice(0, 7),
      credit: user.displayName,
      url: `/v1/photos/${photoId}/1280.webp`,
      thumbUrl: `/v1/photos/${photoId}/320.webp`,
      status: 'pending',
      reason: null,
      owner: user.id,
      sentAt: now(),
      bytes: Buffer.from(await image.arrayBuffer()),
      type: image.type,
    });
    return { status: 201, json: { id: photoId, status: 'pending' } };
  }
  if (resource === 'photos' && id) {
    const photo = photos.get(id);
    if (!photo) throw new Failure(404, 'not_found');
    if (request.method === 'DELETE') {
      if (photo.owner !== requireAccount(request).user.id) throw new Failure(403, 'forbidden');
      photos.delete(id);
      return { status: 204 };
    }
    if (action === 'flag') {
      const noticeId = randomUUID();
      notices.set(noticeId, { noticeId, photoId: id, status: 'open', receivedAt: now() });
      return { status: 201, json: { noticeId } };
    }
    if (photo.status === 'approved') return { bytes: photo.bytes, type: photo.type };
  }
  if (resource === 'notices' && id) {
    const notice = notices.get(id);
    if (notice) return { json: { ...notice, decision: null, reason: null, decidedAt: null } };
  }
  throw new Failure(404, 'not_found');
}

const LOCAL_ORIGIN = /^http:\/\/localhost:\d+$/;

async function respond(request: IncomingMessage, response: ServerResponse) {
  const origin = request.headers.origin;
  response.setHeader('X-Service-Time', String(now()));
  response.setHeader('Vary', 'Origin');
  if (origin && LOCAL_ORIGIN.test(origin)) {
    response.setHeader('Access-Control-Allow-Origin', origin);
    response.setHeader('Access-Control-Expose-Headers', 'X-Service-Time, ETag, Retry-After');
    response.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Device-Id, If-None-Match');
    response.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE');
  }
  if (request.method === 'OPTIONS') return void response.writeHead(204).end();
  try {
    const answer = await handle(request, new URL(request.url ?? '/', `http://localhost:${PORT}`));
    if (answer.etag) {
      response.setHeader('ETag', answer.etag);
      response.setHeader('Cache-Control', 'no-cache');
      if (request.headers['if-none-match'] === answer.etag) return void response.writeHead(304).end();
    }
    const body = answer.bytes ?? (answer.json === undefined ? undefined : JSON.stringify(answer.json));
    response.writeHead(answer.status ?? 200, body === undefined ? {} : { 'Content-Type': answer.type ?? 'application/json' });
    response.end(body);
  } catch (error) {
    const failure = error instanceof Failure || error instanceof Refusal ? error : new Failure(500, 'internal');
    if (failure.status === 500) console.error(error);
    response.writeHead(failure.status, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ error: { code: failure.code, message: failure.message } }));
  }
}

const server = createServer((request, response) => void respond(request, response));
const sockets = new WebSocketServer({ server, path: '/v1/live', maxPayload: 64_000 });
sockets.on('connection', (socket) => {
  socket.on('message', (data) => {
    try {
      const message = JSON.parse(String(data)) as { type: string; bbox: Bbox; routes?: string[] };
      if (message.type !== 'subscribe' || message.bbox?.length !== 4) return socket.close(1008);
      const client: Client = { bbox: message.bbox, routes: message.routes?.length ? new Set(message.routes) : null, sent: new Map() };
      clients.set(socket, client);
      sendFrame(socket, client, 'snapshot');
    } catch {
      socket.close(1007);
    }
  });
  socket.on('close', () => clients.delete(socket));
});
setInterval(() => clients.forEach((client, socket) => sendFrame(socket, client, 'delta')), REFRESH_SECONDS * 1000);
server.listen(PORT, '127.0.0.1', () => console.log(`Mock API on http://localhost:${PORT}, ${vehiclesAt(now(), null, null).length} vehicles`));
