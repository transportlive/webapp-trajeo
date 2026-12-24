import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '@/api';
import { sendEndedSessions } from '@/api/endedSessions';
import { changePassword, forgetSession, restoreSession, session, signIn, signOut } from '@/api/session';
import { endedTokens, secureToken } from '@/lib/secureToken';

jest.mock('@/lib/secureToken', () => jest.requireActual('@/lib/secureToken.web'));

beforeEach(() => AsyncStorage.setItem('trajeo.installed', '1'));

const user = { id: 'u', email: 'a@example.test', displayName: 'A', role: 'user', createdAt: 0, termsVersion: 'x', gamification: true };
const newSession = (name: string) => ({ accessToken: `access-${name}`, refreshToken: `refresh-${name}`, expiresIn: 900, user });

/** Signed in, with a refresh of the session that the server has not answered yet. */
async function pendingRefresh() {
  const sent: { path: string; body: unknown }[] = [];
  let answer = () => {};
  global.fetch = jest.fn(async (url: string, init: RequestInit) => {
    const { pathname: path } = new URL(url);
    sent.push({ path, body: init.body ? JSON.parse(init.body as string) : undefined });
    if (path === '/v1/auth/refresh') await new Promise<void>((resolve) => (answer = resolve));
    return new Response(JSON.stringify(newSession(path === '/v1/auth/refresh' ? 'late' : 'first')));
  }) as unknown as typeof fetch;
  await signIn('a@example.test', 'not-a-real-password');
  const refresh = restoreSession();
  while (!sent.some(({ path }) => path === '/v1/auth/refresh')) await new Promise((resolve) => setTimeout(resolve, 1));
  return { sent, refresh, answer: () => answer() };
}

describe('the end of a session', () => {
  it('is final when a refresh was under way at sign-out, and ends the newest token on the server', async () => {
    const { sent, refresh, answer } = await pendingRefresh();
    const out = signOut();
    await new Promise((resolve) => setTimeout(resolve, 5));
    answer();
    await Promise.all([refresh, out]);
    await sendEndedSessions();
    expect(session.get()).toEqual({ status: 'signedOut', user: null });
    expect(await secureToken.read()).toBeNull();
    expect(sent.at(-1)).toEqual({ path: '/v1/auth/logout', body: { refreshToken: 'refresh-late' } });
  });

  it('is final when the account was deleted during a refresh', async () => {
    const { refresh, answer } = await pendingRefresh();
    await forgetSession();
    answer();
    await refresh;
    expect(session.get().status).toBe('signedOut');
    expect(await secureToken.read()).toBeNull();
    await expect(api.me()).rejects.toMatchObject({ status: 401 });
  });
});

describe('account', () => {
  let calls: { path: string; method: string; headers: Record<string, string>; body: unknown }[] = [];
  let answer: (path: string, method: string, authorization?: string) => { status?: number; json?: unknown } | Promise<{ status?: number; json?: unknown }>;
  beforeEach(() => {
    calls = [];
    global.fetch = jest.fn(async (url: string, init: RequestInit) => {
      const path = new URL(url).pathname;
      const headers = init.headers as Record<string, string>;
      calls.push({ path, method: init.method!, headers, body: init.body ? JSON.parse(init.body as string) : undefined });
      const { status = 200, json } = await answer(path, init.method!, headers.Authorization);
      return new Response(status === 204 ? null : JSON.stringify(json), { status });
    }) as unknown as typeof fetch;
  });
  afterEach(async () => {
    answer = () => ({ status: 204 });
    await signOut();
    await sendEndedSessions();
  });
  const logouts = () => calls.filter(({ path }) => path === '/v1/auth/logout').map(({ body }) => (body as { refreshToken: string }).refreshToken);
  const offline = () => {
    throw new Error('offline');
  };

  it('ends here at once without a network, and on the server when it answers again', async () => {
    answer = () => ({ json: newSession('left') });
    await signIn('a@example.test', 'not-a-real-password');
    answer = offline;
    await signOut();
    expect(session.get().status).toBe('signedOut');
    expect(await secureToken.read()).toBeNull();
    await expect(sendEndedSessions()).rejects.toThrow('offline');
    expect(await endedTokens.read()).toContain('refresh-left');

    // Any request that works tells that the network is back: nothing else is needed.
    calls = [];
    answer = () => ({ json: {} });
    await api.config();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(logouts()).toEqual(['refresh-left']);
    expect(await endedTokens.read()).toBeNull();
  });

  it('keeps an ended session while the server is busy, and drops it once refused', async () => {
    answer = () => ({ json: newSession('left') });
    await signIn('a@example.test', 'not-a-real-password');
    answer = () => refused(503, 'unavailable');
    await signOut();
    await expect(sendEndedSessions()).rejects.toMatchObject({ status: 503 });
    answer = () => refused(401, 'unauthorized');
    await sendEndedSessions();
    expect(await endedTokens.read()).toBeNull();
  });

  it('ends the session that could not be restored when another account signs in', async () => {
    await secureToken.write('refresh-before');
    answer = offline;
    expect(await restoreSession()).toBe(false);
    answer = () => ({ json: newSession('other') });
    await signIn('b@example.test', 'not-a-real-password');
    await sendEndedSessions();
    expect(logouts()).toEqual(['refresh-before']);
    expect(await secureToken.read()).toBe('refresh-other');
  });

  it('does not come back with an app that was removed and installed again', async () => {
    await AsyncStorage.removeItem('trajeo.installed');
    await secureToken.write('refresh-before');
    answer = () => ({ status: 204 });
    expect(await restoreSession()).toBe(true);
    expect(session.get().status).toBe('signedOut');
    await sendEndedSessions();
    expect(calls.map(({ path }) => path)).toEqual(['/v1/auth/logout']);
    // Only the first launch.
    await secureToken.write('refresh-new');
    answer = () => ({ json: newSession('kept') });
    await restoreSession();
    expect(session.get().status).toBe('signedIn');
  });

  const refused = (status: number, code: string) => ({ status, json: { error: { code, message: '' } } });

  it('keeps the session given with a new password, without signing in again', async () => {
    answer = (path) => ({ json: path === '/v1/me' ? { ...user, session: newSession('new') } : newSession('old') });
    await signIn('a@example.test', 'not-a-real-password');
    expect(calls[0].headers['X-Device-Id']).toMatch(/^[0-9a-f-]{36}$/);
    await changePassword('not-a-real-password', 'nor-is-this-one');
    expect(await secureToken.read()).toBe('refresh-new');
    expect(calls.filter(({ path }) => path === '/v1/auth/login')).toHaveLength(1);
    await api.me();
    expect(calls[calls.length - 1].headers.Authorization).toBe('Bearer access-new');
  });

  it('survives a refresh of the old session that ends after the password change', async () => {
    let refuse = (_: unknown) => {};
    answer = (path, method) => {
      if (path === '/v1/auth/refresh') return new Promise((resolve) => (refuse = () => resolve(refused(401, 'unauthorized'))));
      return { json: method === 'PATCH' ? { ...user, session: newSession('new') } : newSession('old') };
    };
    await signIn('a@example.test', 'not-a-real-password');
    const late = restoreSession();
    while (!calls.some(({ path }) => path === '/v1/auth/refresh')) await new Promise((resolve) => setTimeout(resolve, 1));
    await changePassword('not-a-real-password', 'nor-is-this-one');
    refuse(null);
    await late;
    expect(session.get().status).toBe('signedIn');
    expect(await secureToken.read()).toBe('refresh-new');
  });

  it('gives the export whole, with what this version does not know', async () => {
    const copy = { user, moderationDecisions: [{ kind: 'unheard' }] };
    answer = (path) => ({ json: path === '/v1/me/export' ? copy : newSession('old') });
    await signIn('a@example.test', 'not-a-real-password');
    expect(JSON.parse(await api.exportMe())).toEqual(copy);
  });

  it('is deleted with its password, and a wrong one does not end the session', async () => {
    answer = (_, method) => (method === 'DELETE' ? refused(403, 'invalid_credentials') : { json: newSession('old') });
    await signIn('a@example.test', 'not-a-real-password');
    await expect(api.deleteMe('wrong')).rejects.toMatchObject({ status: 403, code: 'invalid_credentials' });
    expect(calls[calls.length - 1]).toMatchObject({ method: 'DELETE', body: { currentPassword: 'wrong' } });
    expect(calls.some(({ path }) => path === '/v1/auth/refresh')).toBe(false);
    expect(session.get().status).toBe('signedIn');
  });
});
