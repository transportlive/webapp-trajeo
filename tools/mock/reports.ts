import type { IncomingMessage } from 'node:http';
import type { BusBody } from '../../src/models/vehicle.ts';
import { distanceMeters } from '../../src/lib/geo.ts';
import { carrierById } from './carriers.ts';
import { accountOf } from './accounts.ts';
import type { Answer, Call } from './http.ts';
import { Failure, jsonOf } from './http.ts';
import { bodies, crowding } from './live.ts';
import { now } from './settings.ts';
import { tripsAt, vehicleOf } from './simulation.ts';

/** What both kinds of report share: who sends it, about which vehicle, from where. */
async function readReport(request: IncomingMessage, kind: 'crowding' | 'body') {
  const body = await jsonOf(request);
  const account = accountOf(request);
  if (!account && !request.headers['x-device-id']) throw new Failure(401, 'unauthorized');
  const trip = tripsAt(now()).find((item) => item.handle === body.vehicleHandle);
  const vehicle = trip && vehicleOf(trip, now());
  if (!vehicle) throw new Failure(409, 'no_vehicle');
  const { capabilities } = carrierById.get(vehicle.carrierId!)!;
  if (vehicle.estimated && !(kind === 'crowding' && capabilities.crowding)) throw new Failure(409, 'no_vehicle');
  if (typeof body.lat === 'number' && distanceMeters(body.lat, body.lon, vehicle.lat, vehicle.lon) > (vehicle.estimated ? 1000 : 500)) throw new Failure(403, 'too_far');
  return { body, account, vehicle };
}

export async function reportRoutes(call: Call): Promise<Answer | undefined> {
  const { request, key } = call;
  switch (key) {
    case 'POST /v1/reports/crowding': {
      const { body, account, vehicle } = await readReport(request, 'crowding');
      const known = crowding.get(vehicle.handle);
      const reports = (known?.reports ?? 0) + 1;
      // One report alone does not make a bus full.
      const fullToConfirm = body.level === 3 && reports < 2;
      const next = { level: fullToConfirm ? 2 : body.level, reports, updatedAt: now(), fullToConfirm };
      crowding.set(vehicle.handle, next);
      if (account) account.points += 5;
      return { json: { vehicleHandle: vehicle.handle, crowding: { ...next, mixed: known !== undefined && !known.fullToConfirm && known.level !== body.level }, positionChecked: typeof body.lat === 'number' } };
    }
  }
  if (key === 'POST /v1/reports/body') {
    const { body, vehicle, account } = await readReport(request, 'body');
    if (!['standard', 'articulated', 'midi'].includes(body.body)) throw new Failure(400, 'bad_request');
    const next = { value: body.body as BusBody, reports: (bodies.get(vehicle.handle)?.reports ?? 0) + 1 };
    bodies.set(vehicle.handle, next);
    if (account) account.points += 5;
    return { json: { vehicleHandle: vehicle.handle, body: next, positionChecked: typeof body.lat === 'number' } };
  }
  return undefined;
}
