import type { Language } from '@/i18n/language';
import type { AdministrationForm, OwnAdministrationRequest } from '@/models/administrationRequest';
import type { Progress } from '@/models/progress';
import type { User } from '@/models/user';
import { request, requestAs } from './client';
import type { Signal } from './client';

const DEVICES = '/v1/me/devices';
const OWN_REQUEST = '/v1/me/administration-request';

export const accountsApi = {
  me: (signal?: Signal) => request<User>('/v1/me', { auth: true, signal }),
  /** A new password goes through `changePassword` of the session module. */
  updateMe: (body: { displayName?: string; gamification?: boolean; language?: Language } | { email: string; currentPassword: string }) =>
    request<User>('/v1/me', { method: 'PATCH', body, auth: true }),
  chooseKind: (kind: 'user' | 'merchant') => request<User>('/v1/me/kind', { method: 'PUT', body: { kind }, auth: true }),
  administrationRequest: (signal?: Signal) => request<OwnAdministrationRequest>(OWN_REQUEST, { auth: true, signal }),
  askForAdministration: (body: AdministrationForm) => request<OwnAdministrationRequest>(OWN_REQUEST, { method: 'PUT', body, auth: true }),
  withdrawAdministrationRequest: () => request<void>(OWN_REQUEST, { method: 'DELETE', auth: true }),
  deleteMe: (currentPassword: string) => request<void>('/v1/me', { method: 'DELETE', body: { currentPassword }, auth: true }),
  exportMe: async () => (await requestAs('/v1/me/export', (response) => response.text(), { auth: true, timeoutMs: 30_000 })).body ?? '',
  progress: (signal?: Signal) => request<Progress>('/v1/me/progress', { auth: true, signal }),
  addDevice: (pushToken: string, platform: string) =>
    request<void>(DEVICES, { method: 'POST', body: { pushToken, platform }, auth: true }),
  removeDevice: (pushToken: string) => request<void>(DEVICES, { method: 'DELETE', body: { pushToken }, auth: true }),
  addBrowser: (subscription: PushSubscriptionJSON) => request<void>(DEVICES, { method: 'POST', body: { platform: 'web', subscription }, auth: true }),
  removeBrowser: (subscription: PushSubscriptionJSON) => request<void>(DEVICES, { method: 'DELETE', body: { platform: 'web', subscription }, auth: true }),
};
