import type { Answer, Call } from './http.ts';
import { vehiclesAt } from './live.ts';
import { feedTime, now } from './settings.ts';
import { tripsAt } from './simulation.ts';

export async function openDataRoutes(call: Call): Promise<Answer | undefined> {
  const { key } = call;
  switch (key) {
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
  return undefined;
}
