import type { CommuteAlert, CommuteRule, CommuteRuleSettings } from '@/models/commuteAlert';
import { request } from './client';
import type { Signal } from './client';

const id = encodeURIComponent;
/** Of the text of the notifications, written by the server. */
const LANGUAGE = 'fr';

export const commuteAlertsApi = {
  commuteAlerts: (signal?: Signal) => request<{ demo: boolean; rules: CommuteRule[]; items: CommuteAlert[] }>('/v1/me/commute-alerts', { auth: true, signal }),
  commuteAlert: (alertId: string, signal?: Signal) => request<CommuteAlert>(`/v1/me/commute-alerts/${id(alertId)}`, { auth: true, signal }),
  deleteCommuteAlert: (alertId: string) => request<void>(`/v1/me/commute-alerts/${id(alertId)}`, { method: 'DELETE', auth: true }),
  putCommuteRule: (commuteId: string, settings: Partial<CommuteRuleSettings>) =>
    request<CommuteRule>(`/v1/me/commutes/${id(commuteId)}/alert`, { method: 'PUT', body: { ...settings, language: LANGUAGE }, auth: true }),
  deleteCommuteRule: (commuteId: string) => request<void>(`/v1/me/commutes/${id(commuteId)}/alert`, { method: 'DELETE', auth: true }),
};
