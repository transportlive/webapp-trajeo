import type { LineRanking, RankingOrder, StatisticsRange, StatisticsReport, StatisticsScope } from '@/models/statistics';
import { id, query, request } from './client';
import type { Signal } from './client';

const scoped = ({ carrier, kind, days }: StatisticsScope) => ({ carrier, kind, days });

export const statisticsApi = {
  statisticsRange: (signal?: Signal) => request<StatisticsRange>('/v1/statistics/range', { signal }),
  networkStatistics: (period: string, scope: StatisticsScope, signal?: Signal) =>
    request<StatisticsReport>(`/v1/statistics/network${query({ period, ...scoped(scope) })}`, { signal }),
  lineStatistics: (routeId: string, period: string, scope: StatisticsScope, signal?: Signal) =>
    request<StatisticsReport>(`/v1/statistics/lines/${id(routeId)}${query({ period, days: scope.days })}`, { signal }),
  lineRanking: (period: string, scope: StatisticsScope, order: RankingOrder, signal?: Signal) =>
    request<LineRanking>(`/v1/statistics/lines${query({ period, ...scoped(scope), order })}`, { signal }),
};
