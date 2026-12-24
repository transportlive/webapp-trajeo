import type { Dataset, OpenStats } from '@/models/openData';
import { request } from './client';
import type { Signal } from './client';

export const openDataApi = {
  stats: (signal?: Signal) => request<OpenStats>('/v1/open/stats', { signal }),
  datasets: (signal?: Signal) => request<{ items: Dataset[] }>('/v1/open/datasets', { signal }),
};
