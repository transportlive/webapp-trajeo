import { clearResources } from '@/api/resource';
import { language } from '@/i18n/language';
import { getDeviceId } from '@/lib/device';
import { isFirstLaunch } from '@/lib/firstLaunch';
import { secureToken } from '@/lib/secureToken';
import { createStore } from '@/lib/store';
import { ApiError, request, setTokenProvider } from './client';
import { rememberEnded } from './endedSessions';
import type { AuthResult, User } from '@/models/user';

export type SessionStatus = 'unknown' | 'signedOut' | 'signedIn';

export const session = createStore<{ status: SessionStatus; user: User | null }>({ status: 'unknown', user: null });

let access: { token: string; expiresAt: number } | null = null;
/** Refresh tokens work once: a second concurrent refresh would revoke the session. */
let refreshing: Promise<string | null> | null = null;

/** Changes with each session that starts or ends: an answer asked for before that comes too late. */
let generation = 0;

async function accept(result: AuthResult) {
  const mine = ++generation;
  access = { token: result.accessToken, expiresAt: Date.now() + result.expiresIn * 1000 };
  await secureToken.write(result.refreshToken);
  if (mine === generation) session.set({ status: 'signedIn', user: result.user });
}

async function endSession() {
  generation++;
  access = null;
  await secureToken.clear();
  session.set({ status: 'signedOut', user: null });
  clearResources('me/');
}

async function runRefresh(): Promise<string | null> {
  const asked = generation;
  const refreshToken = await secureToken.read();
  let answer: AuthResult | null = null;
  if (refreshToken) {
    try {
      answer = await request<AuthResult>('/v1/auth/refresh', { method: 'POST', body: { refreshToken } });
    } catch (error) {
      // Only a refusal ends the session. A network failure keeps it for later.
      if (!(error instanceof ApiError && (error.status === 401 || error.status === 403))) throw error;
    }
  }
  // Meanwhile a password change replaced the session, or the user ended it: that one counts.
  if (asked === generation) {
    if (answer) await accept(answer);
    else await endSession();
  }
  return access?.token ?? null;
}

function refresh(): Promise<string | null> {
  refreshing ??= runRefresh().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

setTokenProvider({
  accessToken: async () => (access && access.expiresAt - Date.now() > 20_000 ? access.token : refresh()),
  renew: async (rejected) => (access && access.token !== rejected ? access.token : refresh()),
});

/** Ends the kept session, if any: here at once, and on the server as soon as it answers. */
async function leaveSession() {
  const refreshToken = await secureToken.read();
  if (!refreshToken) return;
  // A full or blocked storage must not keep the user signed in.
  await rememberEnded(refreshToken).catch(() => {});
  await secureToken.clear();
}

/** Called at launch. Never blocks the map. False when the server could not answer: worth another try. */
export async function restoreSession(): Promise<boolean> {
  // A removed app must not come back signed in.
  if (await isFirstLaunch()) await leaveSession();
  if (!(await secureToken.read())) {
    session.set({ status: 'signedOut' });
    return true;
  }
  return refresh().then(
    () => true,
    () => {
      // The token is still there: the account comes back with the network.
      session.set({ status: 'signedOut' });
      return false;
    },
  );
}

/** An account that could not be restored without a network may still be kept: it leaves its place. */
async function start(result: AuthResult) {
  await leaveSession();
  await accept(result);
}

/** The server slows down password guessing, but not on a device that already signed in. */
const deviceHeaders = async () => ({ 'X-Device-Id': await getDeviceId() });

export async function signIn(email: string, password: string) {
  await start(await request<AuthResult>('/v1/auth/login', { method: 'POST', body: { email, password }, headers: await deviceHeaders() }));
}

/** The e-mails leave in the language that is read now. */
export async function register(body: {
  email: string;
  password: string;
  displayName: string;
  birthDate: string;
  termsVersion: string;
  kind?: 'user' | 'merchant';
}) {
  await start(await request<AuthResult>('/v1/auth/register', { method: 'POST', body: { ...body, language: language() }, headers: await deviceHeaders() }));
}

/** With the key of an opened link. Ends every session of the account; the answer holds a new one for this device. */
export async function resetPassword(key: string, newPassword: string) {
  await start(await request<AuthResult>('/v1/auth/password/reset', { method: 'POST', body: { token: key, newPassword }, headers: await deviceHeaders() }));
}

/** Ends every session of the account, on all devices. The answer holds a new one for this device. */
export async function changePassword(currentPassword: string, newPassword: string) {
  const { session: fresh } = await request<User & { session: AuthResult }>('/v1/me', {
    method: 'PATCH',
    body: { currentPassword, newPassword },
    auth: true,
    // The server forgets the other devices.
    headers: await deviceHeaders(),
  });
  await accept(fresh);
}

export async function signOut() {
  // Its answer replaces the token: the server must be told about the last one.
  await refreshing?.catch(() => {});
  await leaveSession();
  await endSession();
}

export const forgetSession = endSession;
