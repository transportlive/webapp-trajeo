import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { distanceMeters } from '../../src/lib/geo.ts';
import type { Board, BoardContent, BoardData } from '../../src/models/board.ts';
import type { Account } from './accounts.ts';
import { accountByLink, requireAccount } from './accounts.ts';
import { alertIn, alerts } from './alerts.ts';
import { SILENT, carriers } from './carriers.ts';
import { platformIdsOf, platforms, routeById, stopById } from './data.ts';
import type { Answer, Call } from './http.ts';
import { Failure, jsonOf } from './http.ts';
import { vehiclesAt } from './live.ts';
import { departuresOf } from './network.ts';
import { feedTime, now } from './settings.ts';
import type { OwnTelevision } from './televisions.ts';
import { televisionBySecret, televisionView } from './televisions.ts';

export type OwnBoard = Omit<Board, 'televisions'> & { secretHash: string | null; televisions: OwnTelevision[] };
export const MOST: Record<string, number> = { merchant: 5, administration: 20 };
export const hashOf = (secret: string) => createHash('sha256').update(secret).digest('hex');
const view = ({ secretHash: _, televisions, ...board }: OwnBoard): Board => ({ ...board, televisions: televisions.map(televisionView) });

export const mayHave = ({ user }: Account, content: BoardContent) => user.kind === 'administration' || (user.kind === 'merchant' && content.type === 'departures');

function around(area: { lat: number; lon: number; radiusMeters: number }) {
  return [...platforms.values()]
    .map((stop) => ({ stop, meters: distanceMeters(area.lat, area.lon, stop.lat, stop.lon) }))
    .filter(({ meters }) => meters <= area.radiusMeters)
    .sort((a, b) => a.meters - b.meters)
    .slice(0, 40);
}

/** The same answer as the server, from the made-up trips. */
export function dataOf(content: BoardContent): BoardData {
  const watch = content.type === 'watch' ? content : null;
  const area = watch ? watch.area : content.type === 'departures' && content.place.type === 'area' ? content.place : null;
  const stopIds = watch ? watch.stopIds : content.type === 'departures' && content.place.type === 'stops' ? content.place.stopIds : [];
  for (const id of stopIds) if (!stopById(id)) throw new Failure(404, 'unknown_stop');
  for (const id of content.routeIds) if (!routeById.has(id)) throw new Failure(404, 'unknown_line');
  const near = new Map((area ? around(area) : []).map(({ stop, meters }) => [stop.id, Math.round(meters)]));
  const ids = stopIds.length ? stopIds.flatMap(platformIdsOf) : [...near.keys()];
  const wants = (routeId: string | null): routeId is string => {
    const route = routeId ? routeById.get(routeId) : undefined;
    if (!route || !routeId) return false;
    const kinds = content.type === 'departures' ? content.kinds : [];
    return (!content.routeIds.length || content.routeIds.includes(routeId)) && (!kinds.length || kinds.includes(route.kind!)) && (!watch?.carriers.length || watch.carriers.includes(route.carrierId!));
  };
  const seen = new Set<string>();
  const departures = ids
    .flatMap((id) => departuresOf(id, 60))
    .sort((a, b) => (a.expected ?? a.scheduled) - (b.expected ?? b.scheduled))
    .filter(({ routeId, tripId }) => wants(routeId) && (!tripId || (!seen.has(tripId) && seen.add(tripId))))
    .slice(0, 20);
  const vehicles = watch ? vehiclesAt(now(), null, null).filter(({ routeId }) => wants(routeId)) : [];
  const named = new Set(departures.map(({ routeId }) => routeId));
  const data: BoardData = {
    type: content.type,
    time: now(),
    feedTime: feedTime(),
    demo: false,
    silentCarriers: SILENT ? [SILENT] : [],
    missing: 0,
    lines: [],
    stops: [...new Set(departures.map(({ stopId }) => stopId))].map((id) => ({ id, name: platforms.get(id)!.name, distanceMeters: near.get(id) ?? null })),
  };
  if (!watch) data.departures = departures;
  for (const widget of watch?.widgets ?? []) {
    if (widget === 'departures') data.departures = departures;
    if (widget === 'vehicles') {
      const byCarrier = carriers.map(({ id }) => ({ carrierId: id, vehicles: vehicles.filter((vehicle) => vehicle.carrierId === id).length })).filter((item) => item.vehicles);
      data.vehicles = { total: vehicles.length, estimated: vehicles.filter(({ estimated }) => estimated).length, near: area ? vehicles.filter(({ lat, lon }) => distanceMeters(area.lat, area.lon, lat, lon) <= area.radiusMeters).length : null, byCarrier };
    }
    if (widget === 'delays') {
      const known = vehicles.filter(({ delay }) => delay !== null && delay !== undefined);
      const count = (from: number, to: number) => known.filter(({ delay }) => delay! >= from && delay! < to).length;
      const lines = [...new Set(known.filter(({ delay }) => delay! >= 180).map(({ routeId }) => routeId))].filter(wants).slice(0, 8).map((routeId) => {
        const own = known.filter((vehicle) => vehicle.routeId === routeId).map(({ delay }) => delay!).sort((a, b) => a - b);
        named.add(routeId);
        return { routeId, vehicles: own.length, late: own.filter((delay) => delay >= 180).length, medianDelay: own[Math.floor(own.length / 2)] };
      });
      data.delays = { known: known.length, early: count(-Infinity, -60), onTime: count(-60, 180), late: count(180, 600), veryLate: count(600, Infinity), lines };
    }
    if (widget === 'cancelled') {
      const lines = [...routeById.keys()].filter(wants).slice(0, 2);
      lines.forEach((id) => named.add(id));
      data.cancelled = { count: lines.length * 2, items: lines.map((routeId, index) => ({ routeId, headsign: routeById.get(routeId)!.longName, from: 'Gare', scheduled: now() + 600 * (index + 1) })) };
    }
    if (widget === 'detours') {
      const [routeId] = [...routeById.keys()].filter(wants);
      if (routeId) named.add(routeId);
      data.detours = routeId ? { count: 1, items: [{ id: 'demo', since: now() - 5400, routeIds: [routeId], missedStops: ['Place du Marché', 'Église'], missedCount: 3 }] } : { count: 0, items: [] };
    }
    if (widget === 'alerts') {
      const active = alerts.filter((alert) => alert.active && alert.routeIds.some(wants));
      const items = active.slice(0, 8).map((alert) => {
        const inOne = (code: string) => alertIn(alert, code);
        const { id, carrierId, header, language, routeIds } = inOne(content.language === 'turns' ? 'fr' : (content.language ?? 'fr'));
        const headers = content.language === 'turns' ? { fr: header, nl: inOne('nl').header, en: inOne('en').header } : undefined;
        return { id, carrierId: carrierId!, header, language, headers, routeIds };
      });
      items.forEach((item) => item.routeIds.forEach((id) => named.add(id)));
      data.alerts = { count: active.length, items };
    }
    if (widget === 'punctuality') {
      const week = { from: '2026-12-17', to: '2026-12-23' };
      const subjects = content.routeIds.length ? content.routeIds.slice(0, 10).map((routeId) => ({ carrierId: null, routeId })) : (watch?.carriers ?? []).map((carrierId) => ({ carrierId, routeId: null }));
      content.routeIds.forEach((id) => named.add(id));
      data.punctuality = subjects.map((subject, index) => ({ ...subject, ...week, onTimeShare: 0.86 - index * 0.05, medianDelay: 60 + index * 30 }));
    }
  }
  data.lines = [...named].map((id) => routeById.get(id)!);
  return data;
}

export async function displayRoutes({ request, key, path }: Call): Promise<Answer | undefined> {
  if (key === 'GET /v1/display') {
    const secret = request.headers.authorization?.replace('Bearer ', '') ?? '';
    const found = accountByLink(hashOf(secret)) ?? televisionBySecret(secret);
    if (!found || found.account.suspended || !mayHave(found.account, found.board.content)) throw new Failure(401, 'link_ended');
    const shown: { on: boolean; lastUsedDate: string | null } = 'television' in found ? (found.television as OwnTelevision) : found.board.link!;
    shown.on = true;
    shown.lastUsedDate = new Date().toISOString().slice(0, 10);
    const { name, content } = found.board;
    return { json: { name, theme: content.theme, language: content.language ?? 'fr', data: dataOf(content) } };
  }
  if (path[1] !== 'me' || path[2] !== 'boards') return undefined;
  const account = requireAccount(request);
  if (path[4] === 'televisions') return undefined;
  const { screens, user } = account;
  const most = MOST[user.kind ?? 'user'] ?? 0;
  if (key === 'GET /v1/me/boards') return { json: { items: screens.map(view), limit: most } };
  const writes = (request.method === 'POST' || request.method === 'PUT') && !most;
  if (writes) throw new Failure(403, 'forbidden');
  if (key === 'POST /v1/me/boards' || key === 'POST /v1/me/boards/preview') {
    const { name, content } = await jsonOf(request);
    if (!mayHave(account, content)) throw new Failure(403, 'forbidden');
    const data = dataOf(content);
    if (path[3] === 'preview') return { json: { data } };
    if (!String(name ?? '').trim()) throw new Failure(400, 'bad_request');
    if (screens.length >= most) throw new Failure(409, 'conflict');
    const board: OwnBoard = { id: randomUUID(), name, content, createdAt: now(), updatedAt: now(), link: null, secretHash: null, televisions: [] };
    screens.push(board);
    return { status: 201, json: view(board) };
  }
  const board = screens.find(({ id }) => id === path[3]);
  if (!board) throw new Failure(404, 'not_found');
  if (path[4] === 'link') {
    if (request.method === 'POST') {
      const secret = `dsp_${randomBytes(32).toString('base64url')}`;
      board.secretHash = hashOf(secret);
      board.link = { createdAt: now(), lastUsedDate: null, on: false };
      return { status: 201, json: { secret, board: view(board) } };
    }
    board.link = null;
    board.secretHash = null;
    return { status: 204 };
  }
  if (request.method === 'PUT') {
    const { name, content } = await jsonOf(request);
    if (!mayHave(account, content)) throw new Failure(403, 'forbidden');
    dataOf(content);
    Object.assign(board, { name, content, updatedAt: now() });
  }
  if (request.method === 'DELETE') {
    screens.splice(screens.indexOf(board), 1);
    return { status: 204 };
  }
  return { json: view(board) };
}
