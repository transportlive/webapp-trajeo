import type { Page } from '@/models/page';
import type { Notice, OwnPhoto, Photo } from '@/models/photo';
import { id, query, request } from './client';
import type { Signal } from './client';

export const photosApi = {
  photos: (routeId: string, cursor?: string, signal?: Signal) =>
    request<Page<Photo>>(`/v1/photos${query({ routeId, cursor })}`, { signal }),
  myPhotos: (signal?: Signal) => request<Page<OwnPhoto>>('/v1/me/photos', { auth: true, signal }),
  sendPhoto: (form: FormData) =>
    request<{ id: string; status: 'pending' }>('/v1/photos', { method: 'POST', form, auth: true, timeoutMs: 60_000 }),
  deletePhoto: (photoId: string) => request<void>(`/v1/photos/${id(photoId)}`, { method: 'DELETE', auth: true }),
  flagPhoto: (
    photoId: string,
    body: { reason: string; explanation: string; contactName: string; contactEmail: string; goodFaith: boolean },
  ) => request<{ noticeId: string }>(`/v1/photos/${id(photoId)}/flag`, { method: 'POST', body }),
  notice: (noticeId: string, signal?: Signal) => request<Notice>(`/v1/notices/${id(noticeId)}`, { signal }),
};
