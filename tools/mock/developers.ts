import { randomBytes, randomUUID } from 'node:crypto';
import type { ApiToken } from '../../src/models/apiToken.ts';
import type { DeveloperOffer } from '../../src/models/developers.ts';
import { checkPassword, requireAccount } from './accounts.ts';
import type { Answer, Call } from './http.ts';
import { Failure, jsonOf } from './http.ts';
import { now } from './settings.ts';

const DAY = 86_400;
const OFFER: DeveloperOffer = {
  enabled: true,
  unitsPerMinute: 60,
  unitsPerDay: 5000,
  tokensPerAccount: 5,
  tokenDays: [30, 90, 365],
  endpoints: [
    { method: 'GET', path: '/v1/vehicles', units: 5 },
    { method: 'GET', path: '/v1/stops/{id}/departures', units: 1 },
    { method: 'GET', path: '/v1/search', units: 2 },
    { method: 'POST', path: '/v1/plan', units: 10 },
    { method: 'GET', path: '/v1/open/datasets/{file}', units: 5 },
    { method: 'POST', path: '/v1/mcp', units: 1 },
  ],
};

/** The tokens made here open nothing: this server has neither their limits nor the MCP server. */
export async function developerRoutes({ request, key, path }: Call): Promise<Answer | undefined> {
  if (key === 'GET /v1/developers') return { json: OFFER };
  if (path[1] !== 'me' || path[2] !== 'api-tokens') return undefined;
  const account = requireAccount(request);
  const { apiTokens } = account;
  if (key === 'GET /v1/me/api-tokens') {
    return { json: { items: apiTokens, usage: { today: apiTokens.length ? 1240 : 0, perDay: 5000, perMinute: 60, resetsAt: (Math.floor(now() / DAY) + 1) * DAY - 3600 } } };
  }
  if (key === 'POST /v1/me/api-tokens') {
    const body = await jsonOf(request);
    checkPassword(account, body);
    if (!OFFER.tokenDays.includes(body.days) || !String(body.name ?? '').trim()) throw new Failure(400, 'bad_request');
    if (apiTokens.length >= OFFER.tokensPerAccount) throw new Failure(409, 'conflict');
    const token = `nvb_${randomBytes(32).toString('base64url')}`;
    const view: ApiToken = { id: randomUUID(), name: body.name, prefix: token.slice(0, 10), createdAt: now(), expiresAt: now() + body.days * DAY, expired: false, lastUsedDate: null };
    apiTokens.push(view);
    return { status: 201, json: { ...view, token } };
  }
  if (request.method === 'DELETE' && path[3]) {
    const index = apiTokens.findIndex((token) => token.id === path[3]);
    if (index === -1) throw new Failure(404, 'not_found');
    apiTokens.splice(index, 1);
    return { status: 204 };
  }
  return undefined;
}
