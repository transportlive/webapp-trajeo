import type { VehicleKind } from './vehicle';

export type PeriodUnit = 'day' | 'week' | 'month' | 'year';
export type DayFilter = 'all' | 'working' | 'resting';
export type RankingOrder = 'late' | 'punctual' | 'cancelled';

/** Counts are rounded to 5. Null: fewer than 5 trips, zero included, or too few to say anything. */
export interface TripFigures {
  trips: number | null;
  onTimeShare: number | null;
  /** Seconds. */
  medianDelay: number | null;
  p90Delay: number | null;
  cancelled: number | null;
  cancelledShare: number | null;
}

export interface PeriodFigures extends TripFigures {
  /** 0 to 1: part of the time during which delays were really received. */
  observedShare: number;
  observedDays: number;
  workingDays: number;
  carriers: string[];
}

export interface StatisticsPeriod {
  /** `2027-03-05`, `2027-W09`, `2027-03` or `2027`. */
  id: string;
  unit: PeriodUnit;
  from: string;
  to: string;
  /** Last day that is counted, when the period is not over. */
  until: string | null;
  complete: boolean;
}

/** Why two periods are not alike. */
export type Caveat = 'coverage' | 'carriers' | 'days' | 'sample';

export interface PeriodComparison {
  period: StatisticsPeriod;
  /** Null when nothing was observed. */
  figures: PeriodFigures | null;
  caveats: Caveat[];
}

export interface StatisticsLine {
  routeId: string;
  carrierId: string;
  kind: VehicleKind;
  shortName: string;
  longName: string;
}

export interface HourFigures extends TripFigures {
  hour: number;
}

export interface PartFigures {
  period: string;
  figures: PeriodFigures | null;
}

export interface StatisticsReport {
  demo: boolean;
  /** Only in the statistics of one line. */
  line?: StatisticsLine;
  period: StatisticsPeriod;
  navigation: { previous: string | null; next: string | null; units: Record<PeriodUnit, string> };
  figures: PeriodFigures | null;
  parts: PartFigures[];
  /** Null: not kept for this question. */
  hours: HourFigures[] | null;
  previous: PeriodComparison | null;
  years: PeriodComparison[];
}

export interface LineRanking {
  demo: boolean;
  period: StatisticsPeriod;
  minimumTrips: number;
  ranked: number;
  tooSmall: number;
  items: (StatisticsLine & TripFigures)[];
}

export interface StatisticsRange {
  demo: boolean;
  /** Null before the first whole day. */
  from: string | null;
  to: string | null;
  collecting: boolean;
  latest: Record<PeriodUnit, string> | null;
  carriers: { id: string; from: string; to: string }[];
}

/** What the statistics are about, besides the period. */
export interface StatisticsScope {
  carrier: string | null;
  kind: VehicleKind | null;
  days: DayFilter;
}
