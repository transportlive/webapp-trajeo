import { language } from '@/i18n/language';
import type { CommuteAlert, CommuteRule, CommuteRuleSettings } from '@/models/commuteAlert';
import { request } from './client';
import type { Signal } from './client';

const id = encodeURIComponent;

export const commuteAlertsApi = {
  commuteAlerts: (signal?: Signal) => request<{ demo: boolean; rules: CommuteRule[]; items: CommuteAlert[] }>('/v1/me/commute-alerts', { auth: true, signal }),
  commuteAlert: (alertId: string, signal?: Signal) => request<CommuteAlert>(`/v1/me/commute-alerts/${id(alertId)}`, { auth: true, signal }),
  deleteCommuteAlert: (alertId: string) => request<void>(`/v1/me/commute-alerts/${id(alertId)}`, { method: 'DELETE', auth: true }),
  /** The server writes the notifications in this language, until the account changes its own. */
  putCommuteRule: (commuteId: string, settings: Partial<CommuteRuleSettings>) =>
    request<CommuteRule>(`/v1/me/commutes/${id(commuteId)}/alert`, { method: 'PUT', body: { ...settings, language: language() }, auth: true }),
  deleteCommuteRule: (commuteId: string) => request<void>(`/v1/me/commutes/${id(commuteId)}/alert`, { method: 'DELETE', auth: true }),
};
