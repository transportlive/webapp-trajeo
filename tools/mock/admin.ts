import type { AccountSummary, LogEntry, UsageStatistics } from '../../src/models/admin.ts';
import type { AdministrationRequest } from '../../src/models/administrationRequest.ts';
import type { AccountKind } from '../../src/models/user.ts';
import type { Account } from './accounts.ts';
import { accountByEmail, allAccounts, checkPassword, endSessions, removeAccount, requireAccount } from './accounts.ts';
import type { Answer, Call } from './http.ts';
import { Failure, jsonOf, pageOf } from './http.ts';
import { now } from './settings.ts';

const DAY = 86_400;
const log: LogEntry[] = [];

const summary = ({ user, suspended, screens }: Account): AccountSummary => ({
  id: user.id,
  email: user.email,
  displayName: user.displayName,
  kind: user.kind ?? 'user',
  moderator: user.role === 'moderator',
  createdAt: user.createdAt,
  suspendedAt: suspended,
  boards: screens.length,
});

function write(admin: Account, account: Account, action: string, reason: string) {
  log.unshift({ at: now(), admin: admin.user.id, adminName: admin.user.displayName, account: account.user.id, accountName: account.user.displayName, action, reason });
}
const detail = (account: Account) => ({ account: summary(account), log: log.filter((entry) => entry.account === account.user.id) });
const waiting = () => allAccounts().filter(({ asked }) => asked?.state === 'new').length;

/** Invented totals before today. */
function statistics(count: number): UsageStatistics {
  const accounts = allAccounts();
  const byKind = (kind: AccountKind) => accounts.filter(({ user }) => (user.kind ?? 'user') === kind).length;
  const days = Array.from({ length: count }, (_, index) => {
    const wave = 1 + Math.sin(index / 2);
    return {
      date: new Date((now() - (count - 1 - index) * DAY) * 1000).toISOString().slice(0, 10),
      newAccounts: Math.round(3 * wave),
      activeAccounts: Math.round(20 + 8 * wave),
      requests: Math.round(30_000 + 9_000 * wave),
      errors: index % 9 === 4 ? 2 : 0,
      mostLiveConnections: Math.round(40 + 15 * wave),
      mostDisplays: Math.round(3 + wave),
    };
  });
  return {
    accounts: { total: accounts.length, byKind: { user: byKind('user'), merchant: byKind('merchant'), administration: byKind('administration'), admin: byKind('admin') }, suspended: accounts.filter(({ suspended }) => suspended !== null).length, moderators: accounts.filter(({ user }) => user.role === 'moderator').length },
    waitingRequests: waiting(),
    boards: accounts.reduce((sum, { screens }) => sum + screens.length, 0),
    displayLinks: accounts.reduce((sum, { screens }) => sum + screens.filter(({ link }) => link).length, 0),
    apiTokens: accounts.reduce((sum, { apiTokens }) => sum + apiTokens.length, 0),
    liveConnections: 12,
    displays: accounts.reduce((sum, { screens }) => sum + screens.filter(({ link }) => link?.on).length, 0),
    days,
  };
}

async function ownRequest({ request }: Call): Promise<Answer> {
  const account = requireAccount(request);
  const { user } = account;
  if (request.method === 'DELETE') {
    account.asked = null;
    return { status: 204 };
  }
  if (request.method === 'PUT') {
    if (account.asked?.state === 'new' || user.kind === 'administration' || user.kind === 'admin') throw new Failure(409, 'request_waiting');
    const { organisation, position, email, reason } = await jsonOf(request);
    if (![organisation, position, reason].every((text) => String(text ?? '').trim()) || !String(email).includes('@')) throw new Failure(400, 'invalid_field');
    account.asked = { organisation, position, email, reason, createdAt: now(), state: 'new', decidedAt: null, answer: '' };
  }
  return { json: { request: account.asked } };
}

const asAsked = (account: Account, asked: AdministrationRequest) => ({ ...asked, id: account.user.id, displayName: account.user.displayName, accountEmail: account.user.email });

export async function adminRoutes(call: Call): Promise<Answer | undefined> {
  const { request, key, path, params } = call;
  if (path[1] === 'me' && path[2] === 'administration-request') return ownRequest(call);
  if (key === 'PUT /v1/me/kind') {
    const { user, screens } = requireAccount(request);
    const { kind } = await jsonOf(request);
    if (kind !== 'user' && kind !== 'merchant') throw new Failure(400, 'bad_request');
    if (user.kind !== 'user' && user.kind !== 'merchant') throw new Failure(403, 'forbidden');
    if (kind === 'user' && screens.length) throw new Failure(409, 'boards_left');
    user.kind = kind;
    return { json: user };
  }
  if (path[1] !== 'admin') return undefined;
  const admin = requireAccount(request);
  if (admin.user.kind !== 'admin') throw new Failure(403, 'forbidden');
  if (key === 'GET /v1/admin/log') return { json: pageOf(log, params) };
  if (key === 'GET /v1/admin/statistics') return { json: statistics(Number(params.get('days') ?? 30)) };
  if (key === 'GET /v1/admin/requests') {
    const state = params.get('state');
    const found = allAccounts().flatMap((account) => (account.asked && (!state || account.asked.state === state) ? [asAsked(account, account.asked)] : []));
    return { json: { ...pageOf(found, params), waiting: waiting() } };
  }
  if (key === 'POST /v1/admin/accounts/search') {
    const { query = '', kind, suspended, cursor } = await jsonOf(request);
    const text = String(query).toLowerCase();
    const found = allAccounts().map(summary).filter((item) => (`${item.email} ${item.displayName}`.toLowerCase().includes(text) || item.id === query) && (!kind || item.kind === kind) && (!suspended || item.suspendedAt !== null));
    return { json: pageOf(found.reverse(), new URLSearchParams(cursor ? { cursor } : {})) };
  }
  const account = allAccounts().find(({ user }) => user.id === path[3]);
  if (!account) throw new Failure(404, 'not_found');
  if (path[2] === 'requests') {
    const { decision, answer = '' } = await jsonOf(request);
    if (account.asked?.state !== 'new') throw new Failure(404, 'not_found');
    if (decision === 'refused' && !String(answer).trim()) throw new Failure(400, 'invalid_field');
    account.asked = { ...account.asked, state: decision, decidedAt: now(), answer };
    if (decision === 'accepted') account.user.kind = 'administration';
    write(admin, account, `request:${decision}`, answer);
    return { status: 204 };
  }
  if (request.method === 'GET') return { json: detail(account) };
  if (path[4] === 'suspension' && request.method === 'DELETE') {
    account.suspended = null;
    write(admin, account, 'reactivated', '');
    return { json: detail(account) };
  }
  const body = await jsonOf(request);
  checkPassword(admin, body);
  if (!String(body.reason ?? '').trim()) throw new Failure(400, 'invalid_field');
  if (account.user.kind === 'admin' && allAccounts().filter(({ user }) => user.kind === 'admin').length === 1) throw new Failure(409, 'last_admin');
  if (path[4] === 'kind') {
    if (!['user', 'merchant', 'administration'].includes(body.kind)) throw new Failure(400, 'bad_request');
    account.user.kind = body.kind;
    write(admin, account, `kind:${body.kind}`, body.reason);
  } else if (path[4] === 'suspension') {
    account.suspended = now();
    account.apiTokens.length = 0;
    endSessions(account);
    write(admin, account, 'suspended', body.reason);
  } else if (request.method === 'DELETE' && accountByEmail(account.user.email)) {
    write(admin, account, 'deleted', body.reason);
    removeAccount(account);
    return { status: 204 };
  }
  return { json: detail(account) };
}
