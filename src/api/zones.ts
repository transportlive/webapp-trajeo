import type { Zone } from '@/models/zone';
import { id, request } from './client';
import type { Signal } from './client';

export const zonesApi = {
  zones: (signal?: Signal) => request<{ items: Zone[] }>('/v1/me/zones', { auth: true, signal }),
  addZone: (body: Omit<Zone, 'id'>) => request<Zone>('/v1/me/zones', { method: 'POST', body, auth: true }),
  updateZone: (zoneId: string, body: Partial<Omit<Zone, 'id'>>) =>
    request<Zone>(`/v1/me/zones/${id(zoneId)}`, { method: 'PATCH', body, auth: true }),
  deleteZone: (zoneId: string) => request<void>(`/v1/me/zones/${id(zoneId)}`, { method: 'DELETE', auth: true }),
};
