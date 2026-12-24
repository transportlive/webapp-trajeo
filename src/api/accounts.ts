import type { Progress } from '@/models/progress';
import type { User } from '@/models/user';
import { request, requestAs } from './client';
import type { Signal } from './client';

export const accountsApi = {
  me: (signal?: Signal) => request<User>('/v1/me', { auth: true, signal }),
  /** A new password goes through `changePassword` of the session module. */
  updateMe: (body: { displayName?: string; gamification?: boolean } | { email: string; currentPassword: string }) =>
    request<User>('/v1/me', { method: 'PATCH', body, auth: true }),
  deleteMe: (currentPassword: string) => request<void>('/v1/me', { method: 'DELETE', body: { currentPassword }, auth: true }),
  exportMe: async () => (await requestAs('/v1/me/export', (response) => response.text(), { auth: true, timeoutMs: 30_000 })).body ?? '',
  progress: (signal?: Signal) => request<Progress>('/v1/me/progress', { auth: true, signal }),
  addDevice: (pushToken: string, platform: string) =>
    request<void>('/v1/me/devices', { method: 'POST', body: { pushToken, platform }, auth: true }),
  removeDevice: (pushToken: string, platform: string) =>
    request<void>('/v1/me/devices', { method: 'DELETE', body: { pushToken, platform }, auth: true }),
};
