import type { Commute } from '@/models/commute';
import type { DashboardData, DashboardPeriod, Widget } from '@/models/widget';
import { id, query, request } from './client';
import type { Signal } from './client';

export const dashboardApi = {
  commutes: (signal?: Signal) => request<{ items: Commute[] }>('/v1/me/commutes', { auth: true, signal }),
  addCommute: (body: Omit<Commute, 'id'>) => request<Commute>('/v1/me/commutes', { method: 'POST', body, auth: true }),
  updateCommute: (commuteId: string, body: Partial<Omit<Commute, 'id'>>) =>
    request<Commute>(`/v1/me/commutes/${id(commuteId)}`, { method: 'PATCH', body, auth: true }),
  deleteCommute: (commuteId: string) => request<void>(`/v1/me/commutes/${id(commuteId)}`, { method: 'DELETE', auth: true }),
  dashboard: (signal?: Signal) => request<{ widgets: Widget[] }>('/v1/me/dashboard', { auth: true, signal }),
  putDashboard: (widgets: Widget[]) => request<{ widgets: Widget[] }>('/v1/me/dashboard', { method: 'PUT', body: { widgets }, auth: true }),
  dashboardData: (period: DashboardPeriod, signal?: Signal) =>
    request<DashboardData>(`/v1/me/dashboard/data${query({ period })}`, { auth: true, signal, timeoutMs: 30_000 }),
};
