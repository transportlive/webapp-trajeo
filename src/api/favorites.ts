import type { Favorite, FollowKind, Notify } from '@/models/favorite';
import { id, request } from './client';

export const favoritesApi = {
  favorites: () => request<{ items: Favorite[] }>('/v1/me/favorites', { auth: true }),
  putFavorite: (kind: FollowKind, itemId: string, notify: Notify) =>
    request<Favorite>(`/v1/me/favorites/${kind}/${id(itemId)}`, { method: 'PUT', body: { notify }, auth: true }),
  deleteFavorite: (kind: FollowKind, itemId: string) =>
    request<void>(`/v1/me/favorites/${kind}/${id(itemId)}`, { method: 'DELETE', auth: true }),
};
