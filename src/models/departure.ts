export interface Departure {
  routeId: string;
  carrierId?: string;
  tripId: string | null;
  headsign: string | null;
  scheduled: number;
  expected: number | null;
  cancelled: boolean;
  live: boolean;
  vehicleHandle: number | null;
  stopId: string;
  platform?: string | null;
  /** Where `expected` comes from. */
  source?: 'operator' | 'computed' | 'timetable';
}
