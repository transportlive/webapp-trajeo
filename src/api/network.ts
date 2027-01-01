import { language } from '@/i18n/language';
import type { Bbox } from '@/lib/geo';
import { formatBbox } from '@/lib/geo';
import type { RouteDetail, RouteList, RouteShapes } from '@/models/route';
import type { SearchResult } from '@/models/search';
import type { Stop, StopDetail } from '@/models/stop';
import { id, query, request, requestAs } from './client';
import type { Signal } from './client';

/** For the alerts inside an answer. The server writes in French when nothing is asked. */
const other = () => (language() === 'fr' ? null : language());

export const networkApi = {
  /** Null body when the copy with this tag is still good. */
  routes: (etag: string | null) =>
    requestAs('/v1/routes', (response) => response.json() as Promise<RouteList>, { headers: etag ? { 'If-None-Match': etag } : undefined }),
  route: (routeId: string, signal?: Signal) => request<RouteDetail>(`/v1/routes/${id(routeId)}${query({ lang: other() })}`, { signal }),
  /** Every way that these lines take, 20 lines at most. */
  shapes: (routeIds: string[]) => request<{ items: RouteShapes[] }>(`/v1/shapes${query({ routes: routeIds.join(',') })}`),
  /** `carriers` empty = all. */
  stops: (bbox: Bbox, kinds: 'stop' | 'station' | null, signal?: Signal, carriers: string[] = []) =>
    request<{ items: Stop[]; truncated: boolean }>(`/v1/stops${query({ bbox: formatBbox(bbox), kinds, carriers: carriers.join(',') || null })}`, { signal }),
  stop: (stopId: string, signal?: Signal) => request<StopDetail>(`/v1/stops/${id(stopId)}${query({ lang: other() })}`, { signal }),
  search: (text: string, signal?: Signal) => request<SearchResult>(`/v1/search${query({ q: text })}`, { signal }),
};
