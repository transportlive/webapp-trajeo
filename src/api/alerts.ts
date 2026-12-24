import type { Alert } from '@/models/alert';
import type { FeedList } from '@/models/page';
import { query, request } from './client';
import type { Signal } from './client';

export const alertsApi = {
  alerts: (
    params: { routeId?: string; stopId?: string; state?: 'active' | 'upcoming' | 'all'; cursor?: string; limit?: number },
    signal?: Signal,
  ) => request<FeedList<Alert>>(`/v1/alerts${query({ ...params, lang: 'fr' })}`, { signal }),
};
