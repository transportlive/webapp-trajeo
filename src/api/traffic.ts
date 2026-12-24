import type { Bbox } from '@/lib/geo';
import { formatBbox } from '@/lib/geo';
import type { TrafficView } from '@/models/traffic';
import { query, request } from './client';
import type { Signal } from './client';

export const trafficApi = {
  traffic: (bbox: Bbox, zoom: number, signal?: Signal) => request<TrafficView>(`/v1/traffic${query({ bbox: formatBbox(bbox), zoom })}`, { signal }),
};
