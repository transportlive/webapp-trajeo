import type { LatLon } from '@/lib/geo';
import type { GeoPlace } from '@/models/place';
import { request } from './client';
import type { Signal } from './client';

export const addressesApi = {
  /** Their content says where someone lives or goes: always in the body, never in a URL. */
  geocode: (body: { query: string; near?: LatLon; limit?: number }, signal?: Signal) =>
    request<{ items: GeoPlace[] }>('/v1/geocode', { method: 'POST', body, signal }),
  reverseGeocode: ({ lat, lon }: LatLon, signal?: Signal) =>
    request<{ item: GeoPlace | null }>('/v1/geocode/reverse', { method: 'POST', body: { lat, lon }, signal }),
};
