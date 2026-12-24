import { clearResources } from '@/lib/resource';
import { getDeviceId } from '@/lib/device';
import { secureToken } from '@/lib/secureToken';
import { createStore } from '@/lib/store';
import { ApiError, request, setTokenProvider } from './client';
import type { AuthResult, User } from '@/models/user';

export type SessionStatus = 'unknown' | 'signedOut' | 'signedIn';

export const session = createStore<{ status: SessionStatus; user: User | null }>({ status: 'unknown', user: null });

let access: { token: string; expiresAt: number } | null = null;
/** Refresh tokens work once: a second concurrent refresh would revoke the session. */
let refreshing: Promise<string | null> | null = null;

async function accept(result: AuthResult) {
  access = { token: result.accessToken, expiresAt: Date.now() + result.expiresIn * 1000 };
  await secureToken.write(result.refreshToken);
  session.set({ status: 'signedIn', user: result.user });
}

async function endSession() {
  access = null;
  await secureToken.clear();
  session.set({ status: 'signedOut', user: null });
  clearResources('me/');
}

async function runRefresh(): Promise<string | null> {
  const refreshToken = await secureToken.read();
  if (!refreshToken) {
    await endSession();
    return null;
  }
  try {
    await accept(await request<AuthResult>('/v1/auth/refresh', { method: 'POST', body: { refreshToken } }));
    return access?.token ?? null;
  } catch (error) {
    // Only a refusal ends the session. A network failure keeps it for later.
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
      // A password change replaced the session meanwhile: only the old one is refused.
      if ((await secureToken.read()) !== refreshToken) return access?.token ?? null;
      await endSession();
      return null;
    }
    throw error;
  }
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

/** Called at launch. Never blocks the map. False when the server could not answer: worth another try. */
export async function restoreSession(): Promise<boolean> {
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

/** The server slows down password guessing, but not on a device that already signed in. */
const deviceHeaders = async () => ({ 'X-Device-Id': await getDeviceId() });

export async function signIn(email: string, password: string) {
  await accept(await request<AuthResult>('/v1/auth/login', { method: 'POST', body: { email, password }, headers: await deviceHeaders() }));
}

export async function register(body: {
  email: string;
  password: string;
  displayName: string;
  birthDate: string;
  termsVersion: string;
}) {
  await accept(await request<AuthResult>('/v1/auth/register', { method: 'POST', body, headers: await deviceHeaders() }));
}

/** Ends every session of the account, on all devices. The answer holds a new one for this device. */
export async function changePassword(currentPassword: string, newPassword: string) {
  const { session: fresh } = await request<User & { session: AuthResult }>('/v1/me', {
    method: 'PATCH',
    body: { currentPassword, newPassword },
    auth: true,
  });
  await accept(fresh);
}

export async function signOut() {
  const refreshToken = await secureToken.read();
  if (refreshToken) {
    await request('/v1/auth/logout', { method: 'POST', body: { refreshToken } }).catch(() => {
      // The local session ends even when the server cannot be reached.
    });
  }
  await endSession();
}

/** After the account itself was deleted on the server. */
export const forgetSession = endSession;
