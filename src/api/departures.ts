import type { Departure } from '@/models/departure';
import type { FeedList } from '@/models/page';
import { id, query, request } from './client';
import type { Signal } from './client';

export const departuresApi = {
  departures: (stopId: string, limit: number, signal?: Signal) =>
    request<FeedList<Departure>>(`/v1/stops/${id(stopId)}/departures${query({ limit })}`, { signal }),
};
