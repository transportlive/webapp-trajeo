import type { ApiTokenList, CreatedToken } from '@/models/apiToken';
import type { DeveloperOffer } from '@/models/developers';
import { id, request } from './client';
import type { Signal } from './client';

export const apiTokensApi = {
  developerOffer: (signal?: Signal) => request<DeveloperOffer>('/v1/developers', { signal }),
  apiTokens: (signal?: Signal) => request<ApiTokenList>('/v1/me/api-tokens', { auth: true, signal }),
  createApiToken: (body: { name: string; days: number; currentPassword: string }) =>
    request<CreatedToken>('/v1/me/api-tokens', { method: 'POST', body, auth: true }),
  revokeApiToken: (tokenId: string) => request<void>(`/v1/me/api-tokens/${id(tokenId)}`, { method: 'DELETE', auth: true }),
};
