import { distanceMeters } from '../../src/lib/geo.ts';
import type { LiveFrame } from '../../src/live/frame.ts';
import { readFilter } from './filter.ts';
import { encodeHistory } from './frames.ts';
import type { Answer, Call } from './http.ts';
import { Failure, jsonOf, parseBbox, parseRoutes } from './http.ts';
import { vehiclesAt } from './live.ts';
import { FILM, HISTORY_SECONDS, V11, feedTime, now } from './settings.ts';
import { isRecorded, readZone, zoneHistory } from './statistics.ts';

/** Frames of the recorded moments only. The type of the bus is left out, like its speed. */
function recording(from: number, to: number, step: number, at: (time: number) => ReturnType<typeof vehiclesAt>): Answer {
  const frames: LiveFrame[] = [];
  for (let time = Math.ceil(from / step) * step; time <= to; time += step) {
    if (!isRecorded(time, now())) continue;
    const vehicles = at(time).filter((vehicle) => !vehicle.estimated).map((vehicle) => ({ ...vehicle, 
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

export async function historyRoutes(call: Call): Promise<Answer | undefined> {
  const { request, key, params } = call;
  switch (key) {
    case 'GET /v1/history/range':
      return { json: { from: feedTime() - HISTORY_SECONDS, to: feedTime() - 60, stepSeconds: 30, demo: V11 ? true : undefined, film: V11 ? FILM : undefined } };
    case 'GET /v1/history': {
      if (FILM === 'none') throw new Failure(404, 'not_found');
      const [from, to] = [Number(params.get('from')), Number(params.get('to'))];
      if (!from || !to || to < from || to - from > 1800) throw new Failure(400, 'bad_request');
      const filter = readFilter(params);
      return recording(from, to, Math.max(30, Number(params.get('step') ?? 30)), (time) => vehiclesAt(time, parseBbox(params.get('bbox')), parseRoutes(params.get('routes')), filter));
    }
  }
  if (key === 'POST /v1/history/zone') return { json: zoneHistory(readZone(await jsonOf(request), now(), HISTORY_SECONDS), now()) };
  if (key === 'POST /v1/history/zone/frames') {
    if (FILM !== 'all') throw new Failure(404, 'not_found');
    const zone = readZone(await jsonOf(request), now(), HISTORY_SECONDS, 1800);
    const inZone = (vehicle: { lat: number; lon: number }) => distanceMeters(zone.center.lat, zone.center.lon, vehicle.lat, vehicle.lon) <= zone.radiusMeters;
    return recording(zone.from, zone.to, 30, (time) => vehiclesAt(time, null, zone.routes?.length ? new Set(zone.routes) : null).filter(inZone));
  }
  return undefined;
}
