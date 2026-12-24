/**
 * Who can be watched moving in the past: every bus of a circle, only the general map, or nobody.
 * The statistics do not depend on it.
 */
export type FilmMode = 'all' | 'general' | 'none';

export interface HistoryRange {
  from: number;
  to: number;
  stepSeconds: number;
  demo?: boolean;
  /** Left out by servers that have only known `all`. */
  film?: FilmMode;
}

export interface Coverage {
  from: number;
  to: number;
  /** 0 to 1: part of the period that was really recorded. */
  observedShare: number;
}

/**
 * An hour or a day missing from a list was not recorded. One without a number was, with fewer
 * than 5 passages. The numbers are rounded: they do not add up to the total.
 */
export interface HourCount {
  /** Hour of the day in Brussels, 0 to 23, summed over the period. */
  hour: number;
  /** A multiple of 5. Null: fewer than 5, zero included. */
  count: number | null;
  /** Not sent by every server. */
  medianDelay?: number | null;
}

export interface DayCount {
  date: string;
  /** A multiple of 5. Null: fewer than 5, zero included. */
  passages: number | null;
  medianDelay: number | null;
  /** 0 to 1, part of this day that was recorded, counted inside the period asked for. */
  observedShare?: number | null;
}

export interface RouteDelay {
  routeId: string;
  passages: number;
  medianDelay: number | null;
  p90Delay: number | null;
  onTimeShare: number | null;
}
