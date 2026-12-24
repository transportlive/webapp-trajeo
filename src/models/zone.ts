import type { Coverage, DayCount, HourCount, RouteDelay } from './history';

export interface Zone {
  id: string;
  name: string;
  center: { lat: number; lon: number };
  radiusMeters: number;
}

/** Circle and hours that were really counted, after rounding by the server. */
export interface ZoneArea {
  center: { lat: number; lon: number };
  radiusMeters: number;
  from: number;
  to: number;
}

export interface ZoneRequest {
  center: { lat: number; lon: number };
  radiusMeters: number;
  from: number;
  to: number;
  routes?: string[];
}

export interface ZoneHistory {
  /** The figures come from a recorded sample or a made-up history. */
  demo?: boolean;
  /** Left out by servers that do not round the question. */
  zone?: ZoneArea;
  coverage: Coverage;
  /** Carriers whose positions are recorded: the figures are about them only. */
  carriers?: string[];
  /** A multiple of 5. Null: fewer than 5, zero included. */
  passages: number | null;
  medianDelay?: number | null;
  vehiclesPerHour: HourCount[];
  routes: RouteDelay[];
  days: DayCount[];
}
