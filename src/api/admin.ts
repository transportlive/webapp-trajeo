import type { AccountDetail, AccountPage, LogPage, UsageStatistics } from '@/models/admin';
import type { AskedList, RequestState } from '@/models/administrationRequest';
import type { AccountKind } from '@/models/user';
import { id, query, request } from './client';
import type { Signal } from './client';

const ACCOUNTS = '/v1/admin/accounts';
const REQUESTS = '/v1/admin/requests';

/** Why, and the password of the admin: a session left open is not enough. */
export interface Act {
  reason: string;
  currentPassword: string;
}

/** `requestId` is the request that was read. The password is only asked to accept. */
export type Decision = { requestId: string; answer?: string } & ({ decision: 'accepted'; currentPassword: string } | { decision: 'refused' });

export const adminApi = {
  /** In the body: what is typed may be the address of a person. */
  searchAccounts: (body: { query?: string; kind?: AccountKind | null; suspended?: boolean | null; cursor?: string | null }, signal?: Signal) =>
    request<AccountPage>(`${ACCOUNTS}/search`, { method: 'POST', body, auth: true, signal }),
  account: (accountId: string, signal?: Signal) => request<AccountDetail>(`${ACCOUNTS}/${id(accountId)}`, { auth: true, signal }),
  changeAccountKind: (accountId: string, body: Act & { kind: AccountKind }) =>
    request<AccountDetail>(`${ACCOUNTS}/${id(accountId)}/kind`, { method: 'PUT', body, auth: true }),
  suspendAccount: (accountId: string, body: Act) => request<AccountDetail>(`${ACCOUNTS}/${id(accountId)}/suspension`, { method: 'PUT', body, auth: true }),
  reactivateAccount: (accountId: string, currentPassword: string) =>
    request<AccountDetail>(`${ACCOUNTS}/${id(accountId)}/suspension`, { method: 'DELETE', body: { currentPassword }, auth: true }),
  deleteAccount: (accountId: string, body: Act) => request<void>(`${ACCOUNTS}/${id(accountId)}`, { method: 'DELETE', body, auth: true }),
  administrationRequests: (filter: { state?: RequestState | null; cursor?: string | null; limit?: number }, signal?: Signal) =>
    request<AskedList>(`${REQUESTS}${query(filter)}`, { auth: true, signal }),
  decideAdministrationRequest: (accountId: string, body: Decision) => request<void>(`${REQUESTS}/${id(accountId)}`, { method: 'POST', body, auth: true }),
  refuseAdministrationRequests: (body: { requestIds: string[]; answer: string }) => request<{ refused: number }>('/v1/admin/refusals', { method: 'POST', body, auth: true }),
  usageStatistics: (days: number, signal?: Signal) => request<UsageStatistics>(`/v1/admin/statistics${query({ days })}`, { auth: true, signal }),
  adminLog: (cursor: string | null, signal?: Signal) => request<LogPage>(`/v1/admin/log${query({ cursor })}`, { auth: true, signal }),
};
