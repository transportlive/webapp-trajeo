import { api } from '@/api';
import { changePassword, forgetSession, restoreSession, session, signIn, signOut } from '@/api/session';
import { secureToken } from '@/lib/secureToken';

jest.mock('@/lib/secureToken', () => {
  let token: string | null = null;
  return { secureToken: { read: async () => token, write: async (value: string) => void (token = value), clear: async () => void (token = null) } };
});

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
  afterEach(() => signOut());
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

  it('is deleted with its password, and a wrong one does not end the session', async () => {
    answer = (_, method) => (method === 'DELETE' ? refused(403, 'invalid_credentials') : { json: newSession('old') });
    await signIn('a@example.test', 'not-a-real-password');
    await expect(api.deleteMe('wrong')).rejects.toMatchObject({ status: 403, code: 'invalid_credentials' });
    expect(calls[calls.length - 1]).toMatchObject({ method: 'DELETE', body: { currentPassword: 'wrong' } });
    expect(calls.some(({ path }) => path === '/v1/auth/refresh')).toBe(false);
    expect(session.get().status).toBe('signedIn');
  });
});
