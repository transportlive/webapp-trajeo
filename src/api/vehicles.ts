import type { Bbox } from '@/lib/geo';
import { formatBbox } from '@/lib/geo';
import type { NetworkFilter } from '@/lib/networkFilter';
import type { FeedList } from '@/models/page';
import type { Vehicle, VehicleDetail } from '@/models/vehicle';
import { query, request } from './client';
import type { Signal } from './client';

export const vehiclesApi = {
  vehicles: (bbox: Bbox | null, routes: string[] | null, signal?: Signal, filter?: NetworkFilter) =>
    request<FeedList<Vehicle>>(`/v1/vehicles${query({ bbox: bbox && formatBbox(bbox), routes: routes?.join(','), carriers: filter?.carriers.join(',') || null, kinds: filter?.kinds.join(',') || null })}`, { signal }),
  vehicle: (handle: number, signal?: Signal) => request<VehicleDetail>(`/v1/vehicles/${handle}`, { signal }),
};
