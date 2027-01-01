import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { AdministrationRequest } from '../../src/models/administrationRequest.ts';
import type { ApiToken } from '../../src/models/apiToken.ts';
import type { Favorite } from '../../src/models/favorite.ts';
import type { User } from '../../src/models/user.ts';
import type { Boards } from './boards.ts';
import { emptyBoards } from './boards.ts';
import type { OwnBoard } from './displays.ts';
import type { Answer, Call } from './http.ts';
import { Failure, jsonOf } from './http.ts';
import { sendLink } from './recovery.ts';
import { now } from './settings.ts';

const LANGUAGES = new Set(['fr', 'nl', 'en']);

const LEVELS: [string, number][] = [['passenger', 0], ['regular', 40], ['landmark', 150], ['connector', 400], ['lookout', 1000]];

export interface Account {
  user: User;
  salt: Buffer;
  password: Buffer;
  favorites: Map<string, Favorite>;
  /** Tokens of the notifications. */
  devices: Set<string>;
  /** Ids of the devices that signed in. */
  knownDevices: Set<string>;
  points: number;
  boards: Boards;
  apiTokens: ApiToken[];
  /** Since when, or null. */
  suspended: number | null;
  screens: OwnBoard[];
  asked: (AdministrationRequest & { requestId: string }) | null;
}
/** On a real server the owner names them with a command. */
const MODERATOR = /^moderator@/;
const ADMIN = /^admin@/;
const MAX_FAVORITES = 100;
const MAX_DEVICES = 10;
const accounts = new Map<string, Account>();
const accessTokens = new Map<string, { account: Account; until: number }>();
const refreshTokens = new Map<string, Account>();

/** A phone or a browser, as the real server names them. */
function deviceOf(body: any): string {
  const token = body.platform === 'web' ? body.subscription?.endpoint : body.pushToken;
  if (typeof token !== 'string') throw new Failure(400, 'bad_request');
  return token;
}

const hashPassword = (password: string, salt: Buffer) => scryptSync(password, salt, 32);

function openSession(account: Account) {
  const accessToken = randomBytes(24).toString('base64url');
  const refreshToken = randomBytes(24).toString('base64url');
  accessTokens.set(accessToken, { account, until: now() + 900 });
  refreshTokens.set(refreshToken, account);
  return { accessToken, refreshToken, expiresIn: 900, user: account.user };
}

export function replacePassword(account: Account, password: string) {
  account.password = hashPassword(password, account.salt);
  account.apiTokens.length = 0;
  endSessions(account);
  return openSession(account);
}
/** Its owner took the address back. */
export function freeAddress(account: Account) {
  accounts.delete(account.user.email);
  account.user.email = '';
}

export const allAccounts = () => [...accounts.values()];
export const accountByEmail = (email: string) => accounts.get(email);
export function removeAccount(account: Account) {
  accounts.delete(account.user.email);
  endSessions(account);
}
export function accountByLink(secretHash: string) {
  for (const account of accounts.values()) {
    const board = account.screens.find((item) => item.secretHash === secretHash);
    if (board) return { account, board };
  }
  return null;
}

export function endSessions(account: Account) {
  for (const [token, session] of accessTokens) if (session.account === account) accessTokens.delete(token);
  for (const [token, owner] of refreshTokens) if (owner === account) refreshTokens.delete(token);
}

/** 403, not 401: the session itself is still good. */
export function checkPassword(account: Account, body: { currentPassword?: unknown }) {
  if (!timingSafeEqual(account.password, hashPassword(String(body.currentPassword), account.salt))) throw new Failure(403, 'invalid_credentials');
}

export function accountOf(request: IncomingMessage): Account | null {
  const token = request.headers.authorization?.replace('Bearer ', '');
  const session = token ? accessTokens.get(token) : undefined;
  return session && session.until > now() ? session.account : null;
}
export function requireAccount(request: IncomingMessage): Account {
  const account = accountOf(request);
  if (!account) throw new Failure(401, 'unauthorized');
  return account;
}

export async function accountRoutes(call: Call): Promise<Answer | undefined> {
  const { request, key } = call;
  const [, resource, id, action, itemId] = call.path;
  switch (key) {
    case 'POST /v1/auth/register': {
      const body = await jsonOf(request);
      if (!body.termsVersion) throw new Failure(400, 'terms_required');
      if (String(body.password ?? '').length < 10) throw new Failure(400, 'weak_password');
      if (Date.now() - Date.parse(body.birthDate) < 13 * 365.25 * 86_400_000) throw new Failure(403, 'underage');
      if (accounts.has(body.email)) throw new Failure(409, 'email_taken');
      if (body.kind && !['user', 'merchant'].includes(body.kind)) throw new Failure(400, 'bad_request');
      const salt = randomBytes(16);
      const user: User = { id: randomUUID(), email: body.email, displayName: body.displayName, role: MODERATOR.test(body.email) ? 'moderator' : 'user', kind: ADMIN.test(body.email) ? 'admin' : (body.kind ?? 'user'), createdAt: now(), termsVersion: body.termsVersion, gamification: true, emailVerified: false, language: LANGUAGES.has(body.language) ? body.language : 'fr' };
      const account: Account = { user, salt, password: hashPassword(body.password, salt), favorites: new Map(), devices: new Set(), knownDevices: new Set([String(request.headers['x-device-id'])]), points: 0, boards: emptyBoards(), apiTokens: [], suspended: null, screens: [], asked: null };
      accounts.set(body.email, account);
      sendLink(account, 'address');
      return { status: 201, json: openSession(account) };
    }
    case 'POST /v1/auth/login': {
      const body = await jsonOf(request);
      const account = accounts.get(body.email);
      if (!account || !timingSafeEqual(account.password, hashPassword(String(body.password), account.salt))) throw new Failure(401, 'invalid_credentials');
      if (account.suspended) throw new Failure(403, 'suspended');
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
        account.user.emailVerified = false;
        sendLink(account, 'address');
        accounts.set(body.email, account);
      }
      if (body.displayName !== undefined) account.user.displayName = body.displayName;
      if (body.language !== undefined) {
        if (!LANGUAGES.has(body.language)) throw new Failure(400, 'bad_request');
        account.user.language = body.language;
      }
      if (body.gamification !== undefined) account.user.gamification = body.gamification;
      if (body.newPassword === undefined) return { json: account.user };
      const session = replacePassword(account, body.newPassword);
      return { json: { ...account.user, session } };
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
      return { json: { user, favorites: [...favorites.values()], moderationDecisions: [] } };
    }
    case 'GET /v1/me/progress': {
      const { points } = requireAccount(request);
      const next = LEVELS.findIndex(([, from]) => from > points);
      const [level] = LEVELS[next === -1 ? LEVELS.length - 1 : next - 1];
      return { json: { points, level, nextLevelAt: LEVELS[next]?.[1] ?? null, badges: points ? ['first_help'] : [] } };
    }
    case 'GET /v1/me/favorites':
      return { json: { items: [...requireAccount(request).favorites.values()] } };
    case 'POST /v1/me/devices': {
      const { devices } = requireAccount(request);
      const token = deviceOf(await jsonOf(request));
      if (!devices.has(token) && devices.size >= MAX_DEVICES) throw new Failure(409, 'conflict');
      devices.add(token);
      return { status: 204 };
    }
    case 'DELETE /v1/me/devices':
      requireAccount(request).devices.delete(deviceOf(await jsonOf(request)));
      return { status: 204 };
  }
  if (resource === 'me' && id === 'favorites' && action) {
    const { favorites } = requireAccount(request);
    if (request.method === 'DELETE') {
      favorites.delete(`${action}/${itemId}`);
      return { status: 204 };
    }
    if (request.method === 'PUT') {
      const { notify } = await jsonOf(request);
      const item: Favorite = { kind: action as Favorite['kind'], id: itemId, notify, createdAt: now() };
      if (!favorites.has(`${action}/${itemId}`) && favorites.size >= MAX_FAVORITES) throw new Failure(409, 'conflict');
      favorites.set(`${action}/${itemId}`, item);
      return { json: item };
    }
  }
  return undefined;
}
