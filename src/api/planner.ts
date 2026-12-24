import type { PlanRequest, PlanResult } from '@/models/itinerary';
import { request } from './client';
import type { Signal } from './client';

export const plannerApi = {
  /** POST on purpose: coordinates never end up in a URL. */
  plan: (body: PlanRequest, signal?: Signal) =>
    request<PlanResult>('/v1/plan', { method: 'POST', body, signal, timeoutMs: 20_000 }),
};
