import { language } from '@/i18n/language';
import type { Alert } from '@/models/alert';
import type { FeedList } from '@/models/page';
import type { Disruption } from '@/models/disruption';
import { id, query, request } from './client';
import type { Signal } from './client';

export const alertsApi = {
  alerts: (
    params: { routeId?: string; stopId?: string; state?: 'active' | 'upcoming' | 'all'; cursor?: string; limit?: number },
    signal?: Signal,
  ) => request<FeedList<Alert>>(`/v1/alerts${query({ ...params, lang: language() })}`, { signal }),
  alert: (alertId: string, signal?: Signal) => request<Alert>(`/v1/alerts/${id(alertId)}${query({ lang: language() })}`, { signal }),
  /** At most 50 lines. */
  disruptions: (routeIds: string[], signal?: Signal) => request<{ items: Disruption[] }>(`/v1/disruptions${query({ routes: routeIds.join() })}`, { signal }),
};
