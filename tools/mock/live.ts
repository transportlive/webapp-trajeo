import type { Server } from 'node:http';
import type { WebSocket } from 'ws';
import { WebSocketServer } from 'ws';
import type { BusBody } from '../../src/models/vehicle.ts';
import type { Bbox } from '../../src/lib/geo.ts';
import type { LiveFrame, VehicleRecord } from '../../src/live/frame.ts';
import { encodeFrame } from './frames.ts';
import { Failure, inside } from './http.ts';
import { V11, feedTime, now } from './settings.ts';
import type { Filter } from './filter.ts';
import { EVERYTHING, accepts, filterOf } from './filter.ts';
import { REFRESH_SECONDS, nextStopsOf, tripsAt, vehicleOf } from './simulation.ts';

export const crowding = new Map<number, { level: 0 | 1 | 2 | 3; reports: number; updatedAt: number; fullToConfirm: boolean }>();
export const bodies = new Map<number, { value: BusBody; reports: number }>();

export function vehiclesAt(time: number, bbox: Bbox | null, wanted: Set<string> | null, filter: Filter = EVERYTHING) {
  return tripsAt(time).flatMap((trip) => {
    if ((wanted && !wanted.has(trip.pattern.routeId)) || !accepts(filter, trip.pattern)) return [];
    const vehicle = vehicleOf(trip, time);
    if (!vehicle || (bbox && !inside(bbox, vehicle))) return [];
    return [{ ...vehicle, body: bodies.get(vehicle.handle)?.value ?? vehicle.body, crowding: crowding.get(vehicle.handle)?.level ?? vehicle.crowding }];
  });
}

const toRecord = (vehicle: ReturnType<typeof vehiclesAt>[number]): VehicleRecord => (V11 ? vehicle : { ...vehicle, body: 'unknown' });

const MAX_VEHICLES = 128;

interface Client {
  bbox: Bbox;
  routes: Set<string> | null;
  filter: Filter;
  sent: Map<number, string>;
}
const clients = new Map<WebSocket, Client>();

function sendFrame(socket: WebSocket, client: Client, kind: LiveFrame['kind']) {
  const vehicles = vehiclesAt(now(), client.bbox, client.routes, client.filter).map(toRecord);
  const present = new Set(vehicles.map((vehicle) => vehicle.handle));
  const changed = vehicles.filter((vehicle) => {
    const signature = `${vehicle.body}/${vehicle.positionTime}/${vehicle.crowding}/${vehicle.stale}`;
    if (kind === 'delta' && client.sent.get(vehicle.handle) === signature) return false;
    client.sent.set(vehicle.handle, signature);
    return true;
  });
  const removed = kind === 'delta' ? [...client.sent.keys()].filter((handle) => !present.has(handle)) : [];
  for (const handle of [...client.sent.keys()]) if (!present.has(handle)) client.sent.delete(handle);
  // Like the server: what does not fit in one message follows at once in deltas.
  for (let at = 0; at === 0 || at < changed.length; at += MAX_VEHICLES) {
    const vehicles = changed.slice(at, at + MAX_VEHICLES);
    socket.send(encodeFrame({ kind: at ? 'delta' : kind, feedTime: feedTime(), vehicles, removed: at ? [] : removed }));
  }
}

export function vehicleDetail(handle: number) {
  const time = now();
  const trip = tripsAt(time).find((item) => item.handle === handle);
  const vehicle = trip && vehicleOf(trip, time);
  if (!trip || !vehicle) throw new Failure(404, 'not_found');
  return {
    ...vehicle,
    routeIndex: undefined,
    body: V11 ? (bodies.get(handle) ?? { value: vehicle.body, reports: vehicle.body === 'unknown' ? 0 : 2 }) : undefined,
    kind: V11 ? vehicle.kind : undefined,
    crowding: crowding.get(handle) ?? { level: 0, reports: 0, updatedAt: null, mixed: false, fullToConfirm: false },
    directionId: trip.pattern.dir,
    startDate: new Date(trip.start * 1000).toISOString().slice(0, 10),
    nextStops: nextStopsOf(trip, time),
    shape: trip.pattern.shape,
    feedTime: feedTime(),
  };
}

export function serveLive(server: Server) {
  const sockets = new WebSocketServer({ server, path: '/v1/live', maxPayload: 64_000 });
  sockets.on('connection', (socket) => {
    socket.on('message', (data) => {
      try {
        const message = JSON.parse(String(data)) as { type: string; bbox: Bbox; routes?: string[]; carriers?: string[]; kinds?: string[] };
        if (message.type !== 'subscribe' || message.bbox?.length !== 4) return socket.close(1008);
        const client: Client = { bbox: message.bbox, routes: message.routes?.length ? new Set(message.routes) : null, filter: filterOf(message), sent: new Map() };
        clients.set(socket, client);
        sendFrame(socket, client, 'snapshot');
      } catch {
        socket.close(1007);
      }
    });
    socket.on('close', () => clients.delete(socket));
  });
  setInterval(() => clients.forEach((client, socket) => sendFrame(socket, client, 'delta')), REFRESH_SECONDS * 1000);
}
