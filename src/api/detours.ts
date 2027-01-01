import { language } from '@/i18n/language';
import type { Bbox } from '@/lib/geo';
import { formatBbox } from '@/lib/geo';
import type { Detour, DetourList } from '@/models/detour';
import { query, request } from './client';
import type { Signal } from './client';

export interface DetourQuestion {
  bbox?: Bbox;
  routes?: string[];
  stops?: string[];
  trips?: string[];
  carriers?: string[];
  source?: 'observed' | 'announced';
}

export const detoursApi = {
  detours: ({ bbox, routes, stops, trips, carriers, source }: DetourQuestion, signal?: Signal) =>
    request<DetourList>(
      `/v1/detours${query({
        bbox: bbox && formatBbox(bbox),
        routes: routes?.join(),
        stops: stops?.join(),
        trips: trips?.join(),
        carriers: carriers?.length ? carriers.join() : undefined,
        source,
        lang: language(),
      })}`,
      { signal },
    ),
  detour: (id: string, signal?: Signal) => request<Detour>(`/v1/detours/${encodeURIComponent(id)}${query({ lang: language() })}`, { signal }),
};
