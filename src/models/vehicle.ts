export type VehicleKind = 'train' | 'metro' | 'tram' | 'bus';

export type BusBody = 'unknown' | 'standard' | 'articulated' | 'midi';

export type CrowdingLevel = 0 | 1 | 2 | 3;

export interface Crowding {
  level: CrowdingLevel;
  reports: number;
  updatedAt: number | null;
  mixed?: boolean;
  /** Reported full, but by too few independent riders. The level is then 2. */
  fullToConfirm?: boolean;
}

export interface Vehicle {
  handle: number;
  carrierId?: string;
  kind?: VehicleKind;
  routeId: string | null;
  /** Null when the operator gives no trip. */
  tripId: string | null;
  headsign: string | null;
  lat: number;
  lon: number;
  bearing: number | null;
  speedKmh: number | null;
  delay: number | null;
  crowding: CrowdingLevel;
  atStop: boolean;
  stale: boolean;
  /** Computed from the timetable and the announced delay: no speed, and never "at stop". */
  estimated?: boolean;
  positionTime: number;
}

export interface NextStop {
  stopId: string;
  name: string;
  sequence: number;
  scheduled: number;
  expected: number | null;
  skipped: boolean;
  lat: number;
  lon: number;
}

export interface VehicleDetail extends Omit<Vehicle, 'crowding'> {
  body?: { value: BusBody; reports: number };
  crowding: Crowding;
  directionId: number | null;
  startDate: string;
  nextStops: NextStop[];
  shape: string | null;
  feedTime: number;
}
