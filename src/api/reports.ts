import { getDeviceId } from '@/lib/device';
import type { BodyReceipt, CrowdingReceipt } from '@/models/report';
import type { BusBody, CrowdingLevel } from '@/models/vehicle';
import { request } from './client';

export const reportsApi = {
  reportCrowding: async (body: { vehicleHandle: number; level: CrowdingLevel; lat?: number; lon?: number }, auth: boolean) =>
    request<CrowdingReceipt>('/v1/reports/crowding', {
      method: 'POST',
      body,
      auth,
      headers: { 'X-Device-Id': await getDeviceId() },
    }),
  reportBody: async (body: { vehicleHandle: number; body: Exclude<BusBody, 'unknown'>; lat?: number; lon?: number }, auth: boolean) =>
    request<BodyReceipt>('/v1/reports/body', {
      method: 'POST',
      body,
      auth,
      headers: { 'X-Device-Id': await getDeviceId() },
    }),
};
