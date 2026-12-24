import type { Carrier, CarrierStatus } from '@/models/carrier';
import type { TicketOptions } from '@/models/ticket';
import { id, request, requestAs } from './client';
import type { Signal } from './client';

export const carriersApi = {
  /** Null body when the copy with this tag is still good. */
  carriers: (etag: string | null) =>
    requestAs('/v1/carriers', (response) => response.json() as Promise<{ items: Carrier[] }>, { headers: etag ? { 'If-None-Match': etag } : undefined }),
  carrier: (carrierId: string, signal?: Signal) => request<CarrierStatus>(`/v1/carriers/${id(carrierId)}`, { signal }),
  carrierTickets: (carrierId: string, signal?: Signal) => request<TicketOptions>(`/v1/carriers/${id(carrierId)}/tickets`, { signal }),
};
