/**
 * Development server that speaks docs/api-contract.md of backend-bus
 * with made-up trips. MOCK_V11=0 makes it answer like a server that only knows the first version;
 * MOCK_SILENT=sncb silences one company, MOCK_EXTRA=1 adds one that the app does not know, MOCK_HEADWAY=60 fills the roads;
 * MOCK_FILM=general or none closes the films; MOCK_STATISTICS=none is the first day of the statistics;
 * MOCK_MAIL=none sends no e-mail, otherwise GET /mock/mails shows the links;
 * MOCK_TRAFFIC=none hides the traffic layer, first is its first days. Never part of the app: nothing under src/ imports it, and the app only
 * reaches it when EXPO_PUBLIC_API_URL points here (`npm run web:mock`).
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createServer } from 'node:http';
import { accountRoutes } from './accounts.ts';
import { adminRoutes } from './admin.ts';
import { addressRoutes } from './addresses.ts';
import { boardRoutes } from './boards.ts';
import { carrierRoutes } from './carrierRoutes.ts';
import { commuteAlertRoutes } from './commuteAlerts.ts';
import { contributionRoutes } from './contributions.ts';
import { detourRoutes } from './detours.ts';
import { historyRoutes } from './history.ts';
import { developerRoutes } from './developers.ts';
import { displayRoutes } from './displays.ts';
import type { Answer } from './http.ts';
import { Failure } from './http.ts';
import { networkRoutes } from './network.ts';
import { networkStatisticsRoutes } from './networkStatistics.ts';
import { openDataRoutes } from './openData.ts';
import { photoRoutes } from './photos.ts';
import { reportRoutes } from './reports.ts';
import { PORT, V11, now } from './settings.ts';
import { televisionRoutes } from './televisions.ts';
import { trafficRoutes } from './traffic.ts';
import { recoveryRoutes } from './recovery.ts';
import { serveLive, vehiclesAt } from './live.ts';

const MODULES = [networkRoutes, carrierRoutes, accountRoutes, photoRoutes, reportRoutes, historyRoutes, addressRoutes, boardRoutes, openDataRoutes, networkStatisticsRoutes, developerRoutes, detourRoutes, trafficRoutes, contributionRoutes, displayRoutes, televisionRoutes, adminRoutes, recoveryRoutes, commuteAlertRoutes];
/** What a server of the first version answers to. */
const FIRST_MODULES = MODULES.filter((routes) => routes !== addressRoutes && routes !== carrierRoutes && routes !== boardRoutes && routes !== networkStatisticsRoutes && routes !== developerRoutes && routes !== detourRoutes && routes !== trafficRoutes && routes !== contributionRoutes && routes !== displayRoutes && routes !== televisionRoutes && routes !== adminRoutes && routes !== recoveryRoutes && routes !== commuteAlertRoutes);

export async function handle(request: IncomingMessage, url: URL): Promise<Answer> {
  const { searchParams: params } = url;
  const path = url.pathname.split('/').slice(1).map(decodeURIComponent);
  const key = `${request.method} /${path.join('/')}`;
  if (key === 'GET /healthz' || key === 'GET /readyz') return { json: { status: 'ok' } };
  for (const routes of V11 ? MODULES : FIRST_MODULES) {
    const answer = await routes({ request, key, path, params });
    if (answer) return answer;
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
    const failure = error instanceof Failure ? error : new Failure(500, 'internal');
    if (failure.status === 500) console.error(error);
    response.writeHead(failure.status, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ error: { code: failure.code, message: failure.message } }));
  }
}

export const server = createServer((request, response) => void respond(request, response));
serveLive(server);
server.listen(PORT, '127.0.0.1', () => console.log(`Mock API on http://localhost:${PORT}, ${vehiclesAt(now(), null, null).length} vehicles`));
