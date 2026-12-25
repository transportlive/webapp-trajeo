import { getDeviceId } from '@/lib/device';
import type { User } from '@/models/user';
import { request } from './client';
import type { Signal } from './client';

/** A device that already signed in is recognised: see "E-mails" in the contract. */
const deviceHeaders = async () => ({ 'X-Device-Id': await getDeviceId() });

export const recoveryApi = {
  /** The same answer whether an account has this address or not. */
  forgotPassword: async (email: string) => request<void>('/v1/auth/password/forgotten', { method: 'POST', body: { email }, headers: await deviceHeaders() }),
  /** Does not use the link. */
  readPasswordLink: async (token: string, signal?: Signal) =>
    request<{ gives: 'password' | 'address' }>('/v1/auth/password/link', { method: 'POST', body: { token }, headers: await deviceHeaders(), signal }),
  takeAddressBack: (token: string) => request<void>('/v1/auth/password/take-back', { method: 'POST', body: { token } }),
  sendAddressLink: () => request<void>('/v1/me/email/send', { method: 'POST', auth: true }),
  confirmAddress: (token: string) => request<User>('/v1/me/email/verify', { method: 'POST', body: { token }, auth: true }),
};
