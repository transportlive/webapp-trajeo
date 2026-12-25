import type { FoundTelevision, OpenedTelevision, Television } from '@/models/television';
import { id, request } from './client';
import type { Signal } from './client';

const PATH = '/v1/televisions';
const boardPath = (boardId: string) => `/v1/me/boards/${id(boardId)}/televisions`;
const bearer = (secret: string) => ({ Authorization: `Bearer ${secret}` });

/** The first three are for a television, which has no account. The others are for the owner of its board. */
export const televisionsApi = {
  openTelevision: (signal?: Signal) => request<OpenedTelevision>(PATH, { method: 'POST', signal }),
  /** The secret is null until somebody has typed the code. */
  awaitTelevision: (secret: string, signal?: Signal) => request<{ secret: string | null }>(PATH, { headers: bearer(secret), signal }),
  leaveTelevision: (secret: string) => request<void>(PATH, { method: 'DELETE', headers: bearer(secret) }),
  /** Connects nothing. */
  findTelevision: (code: string) => request<FoundTelevision>('/v1/me/televisions/code', { method: 'POST', body: { code }, auth: true }),
  connectTelevision: (boardId: string, body: { code: string; name: string }) => request<Television>(boardPath(boardId), { method: 'POST', body, auth: true }),
  disconnectTelevision: (boardId: string, televisionId: string) => request<void>(`${boardPath(boardId)}/${id(televisionId)}`, { method: 'DELETE', auth: true }),
};
