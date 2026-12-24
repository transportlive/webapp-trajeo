import type { Coverage, DayCount, HourCount, RouteDelay } from './history';
import type { ZoneArea } from './zone';

/** Exactly the parameter of each type. */
export interface WidgetParams {
  routePunctuality: { routeId: string };
  routeByHour: { routeId: string };
  stopReliability: { stopId: string };
  commute: { commuteId: string };
  zoneActivity: { zoneId: string };
  crowdingByHour: { routeId: string };
  /** The followed lines of the account. */
  disruptions: Record<string, never>;
  contributions: Record<string, never>;
}

/** What `data` holds for each type. */
export interface WidgetData {
  routePunctuality: {
    onTimeShare: number | null;
    networkOnTimeShare: number | null;
    days: { date: string; passages: number; onTimeShare: number | null; networkOnTimeShare: number | null; observedShare?: number | null }[];
  };
  routeByHour: { hours: { hour: number; passages: number; medianDelay: number | null; p90Delay: number | null }[] };
  stopReliability: { medianDelay: number | null; p90Delay: number | null; onTimeShare: number | null; routes: RouteDelay[] };
  commute: {
    usualDelay: number | null;
    cancelledShare: number | null;
    /** Brussels time, "07:42". */
    departureFor90: string | null;
    arriveBy: string | null;
    departureRouteId?: string | null;
    /** Days on which this departure was measured, over the last 30. */
    departureSample?: number | null;
    /** Share of them that arrived by `arriveBy`. */
    departureOnTimeShare?: number | null;
    /** Day whose timetable was read. */
    departureDate?: string | null;
  };
  zoneActivity: { zone?: ZoneArea; carriers?: string[]; passages: number | null; medianDelay: number | null; hours: HourCount[]; days: DayCount[] };
  crowdingByHour: { hours: { hour: number; reports: number; seats: number; standing: number; full: number }[] };
  disruptions: { cancelled: number; alerts: number; routes: { routeId: string; cancelled: number; alerts: number }[] };
  contributions: { reports: number; confirmed: number; confirmations: number; points: number };
}

export type WidgetType = keyof WidgetParams;

export interface Widget {
  id: string;
  type: WidgetType;
  params: Record<string, string>;
}

export interface ResultOf<T extends WidgetType> {
  id: string;
  type: T;
  coverage: Coverage | null;
  /** False when the carrier publishes no delays: there will never be figures. */
  available?: boolean;
  /** Number of passages, or of reports, behind the figures. */
  sample: number;
  /** Null under the threshold, except for alerts in force. */
  data: WidgetData[T] | null;
}

/** One case per type, so that a check on `type` also tells what `data` holds. */
export type WidgetResult = { [T in WidgetType]: ResultOf<T> }[WidgetType];

export type DashboardPeriod = '7d' | '30d' | '12m';

export interface DashboardData {
  feedTime: number;
  demo: boolean;
  widgets: WidgetResult[];
}
