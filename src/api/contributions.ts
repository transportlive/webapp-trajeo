import type { Contribution, ContributionList, ContributionState } from '@/models/contribution';
import { id, query, request } from './client';
import type { Signal } from './client';

const LIST = '/v1/moderation/contributions';

/** For moderators only. The requests come from the site of the project, never from the app. */
export const contributionsApi = {
  contributions: (filter: { state?: ContributionState | null; cursor?: string | null; limit?: number }, signal?: Signal) =>
    request<ContributionList>(`${LIST}${query(filter)}`, { auth: true, signal }),
  contribution: (contributionId: string, signal?: Signal) => request<Contribution>(`${LIST}/${id(contributionId)}`, { auth: true, signal }),
  changeContribution: (contributionId: string, body: { state?: ContributionState; note?: string }) =>
    request<Contribution>(`${LIST}/${id(contributionId)}`, { method: 'PATCH', body, auth: true }),
  deleteContribution: (contributionId: string) => request<void>(`${LIST}/${id(contributionId)}`, { method: 'DELETE', auth: true }),
};
