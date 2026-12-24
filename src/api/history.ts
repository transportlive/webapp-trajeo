import type { Bbox } from '@/lib/geo';
import { formatBbox } from '@/lib/geo';
import type { HistoryRange } from '@/models/history';
import type { ZoneHistory, ZoneRequest } from '@/models/zone';
import { query, request, requestAs } from './client';
import type { Signal } from './client';

export const historyApi = {
  /** Both ends are null before the first recording: an empty range here. */
  historyRange: async (signal?: Signal): Promise<HistoryRange> => {
    const { from, to, ...rest } = await request<Omit<HistoryRange, 'from' | 'to'> & { from: number | null; to: number | null }>('/v1/history/range', { signal });
    return { ...rest, from: from ?? 0, to: to ?? 0 };
  },
  history: async (from: number, to: number, bbox: Bbox | null, routes: string[] | null, step: number | null, signal?: Signal) => {
    const params = query({ from, to, bbox: bbox && formatBbox(bbox), routes: routes?.join(','), step });
    const { body } = await requestAs(`/v1/history${params}`, (response) => response.arrayBuffer(), { signal, timeoutMs: 20_000 });
    return body ?? new ArrayBuffer(0);
  },
  zoneHistory: (body: ZoneRequest, signal?: Signal) =>
    request<ZoneHistory>('/v1/history/zone', { method: 'POST', body, signal, timeoutMs: 30_000 }),
  zoneFrames: async (body: ZoneRequest, signal?: Signal) => {
    const answer = await requestAs('/v1/history/zone/frames', (response) => response.arrayBuffer(), { method: 'POST', body, signal, timeoutMs: 30_000 });
    return answer.body ?? new ArrayBuffer(0);
  },
};
