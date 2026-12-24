import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import type { VehicleKind } from '@/models/vehicle';
import type { DayFilter, StatisticsScope } from '@/models/statistics';
import { unitOf } from '@/lib/statistics';

const FILTERS: DayFilter[] = ['all', 'working', 'resting'];

type Params = { period?: string; carrier?: string; kind?: string; days?: string };

/** The address of the page holds the question: it can be shared, and "back" works. */
export function useQuestion() {
  const { period, carrier, kind, days } = useLocalSearchParams<Params>();
  const scope = useMemo<StatisticsScope>(
    () => ({
      carrier: carrier || null,
      kind: (kind || null) as VehicleKind | null,
      days: FILTERS.find((name) => name === days) ?? 'all',
    }),
    [carrier, kind, days],
  );
  return {
    /** Null: not chosen yet, or not understood. */
    period: period && unitOf(period) ? period : null,
    scope,
    setPeriod: (value: string) => router.setParams({ period: value }),
    setScope: (value: StatisticsScope) => router.setParams({ carrier: value.carrier ?? '', kind: value.kind ?? '', days: value.days === 'all' ? '' : value.days }),
  };
}

export const scopeKey = ({ carrier, kind, days }: StatisticsScope) => [carrier ?? '', kind ?? '', days].join('/');
