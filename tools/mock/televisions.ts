import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import type { Television } from '../../src/models/television.ts';
import { allAccounts, requireAccount } from './accounts.ts';
import { MOST, hashOf } from './displays.ts';
import type { Answer, Call } from './http.ts';
import { Failure, jsonOf } from './http.ts';
import { now } from './settings.ts';

export type OwnTelevision = Television & { waiting: string | null; secretHash: string | null };
export const televisionView = ({ waiting: _, secretHash: __, ...television }: OwnTelevision): Television => television;

const LETTERS = '23456789CFHJKMNPRTVWXY';
/** `MOCK_CODE_SECONDS=20` shows what happens when a code runs out. */
const SECONDS = Number(process.env.MOCK_CODE_SECONDS) || 600;
const MOST_TELEVISIONS: Record<string, number> = { merchant: 10, administration: 60 };
/** By the hash of the secret that waits. */
const waiting = new Map<string, { code: string; since: number }>();

const all = () => allAccounts().flatMap((account) => account.screens.flatMap((board) => board.televisions.map((television) => ({ account, board, television }))));
export const televisionBySecret = (secret: string) => all().find(({ television }) => television.secretHash === hashOf(secret)) ?? null;

function find(typed: unknown) {
  const code = String(typed ?? '').toUpperCase().replace(/[\s-]/g, '');
  const found = [...waiting].find(([, item]) => item.code === code && now() - item.since < SECONDS);
  if (!found) throw new Failure(404, 'unknown_code');
  return { hash: found[0], ...found[1] };
}

/** The same answers as the server, without its limits. */
export async function televisionRoutes({ request, key, path }: Call): Promise<Answer | undefined> {
  const secret = request.headers.authorization?.replace('Bearer ', '') ?? '';
  if (key === 'POST /v1/televisions') {
    const code = Array.from({ length: 8 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
    const made = `tvw_${randomBytes(32).toString('base64url')}`;
    waiting.set(hashOf(made), { code, since: now() });
    return { status: 201, json: { code, secret: made, expiresIn: SECONDS } };
  }
  if (key === 'GET /v1/televisions') {
    const own = waiting.get(hashOf(secret));
    if (own && now() - own.since < SECONDS) return { json: { secret: null } };
    const connected = all().find(({ television }) => television.waiting === hashOf(secret));
    if (!connected) throw new Failure(401, 'code_ended');
    const made = `tvd_${randomBytes(32).toString('base64url')}`;
    connected.television.secretHash = hashOf(made);
    return { json: { secret: made } };
  }
  if (key === 'DELETE /v1/televisions') {
    const found = televisionBySecret(secret);
    if (found) found.board.televisions = found.board.televisions.filter((item) => item !== found.television);
    return { status: 204 };
  }
  if (path[1] !== 'me' || (path[2] !== 'televisions' && path[4] !== 'televisions')) return undefined;
  const { user, screens } = requireAccount(request);
  const kind = user.kind ?? 'user';
  if (request.method === 'POST' && !MOST[kind]) throw new Failure(403, 'forbidden');
  if (key === 'POST /v1/me/televisions/code') {
    const { code, since } = find((await jsonOf(request)).code);
    return { json: { code, waitingSince: since, sameNetwork: true } };
  }
  const board = screens.find(({ id }) => id === path[3]);
  if (!board) throw new Failure(404, 'not_found');
  if (request.method === 'POST') {
    const body = await jsonOf(request);
    const { hash } = find(body.code);
    if (screens.reduce((sum, { televisions }) => sum + televisions.length, 0) >= MOST_TELEVISIONS[kind]) throw new Failure(409, 'conflict');
    waiting.delete(hash);
    const television: OwnTelevision = { id: randomUUID(), name: String(body.name).trim(), createdAt: now(), lastUsedDate: null, on: false, waiting: hash, secretHash: null };
    board.televisions.push(television);
    return { status: 201, json: televisionView(television) };
  }
  const left = board.televisions.filter(({ id }) => id !== path[5]);
  if (left.length === board.televisions.length) throw new Failure(404, 'not_found');
  board.televisions = left;
  return { status: 204 };
}
