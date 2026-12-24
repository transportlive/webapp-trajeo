import type { VehicleKind } from './vehicle';

export interface PlanPlace {
  name?: string | null;
  stopId?: string | null;
  platform?: string | null;
  lat: number;
  lon: number;
}

export interface PlanLeg {
  mode: 'walk' | VehicleKind;
  carrierId?: string | null;
  from: PlanPlace;
  to: PlanPlace;
  departure: number;
  arrival: number;
  scheduledDeparture?: number | null;
  scheduledArrival?: number | null;
  routeId?: string | null;
  tripId?: string | null;
  headsign?: string | null;
  stops: { stopId: string; name: string; lat: number; lon: number; scheduled: number; expected?: number | null }[];
  shape: string | null;
  delay?: number | null;
}

export interface Itinerary {
  departure: number;
  arrival: number;
  transfers: number;
  walkMeters: number;
  /** In travel order. */
  carriers?: string[];
  legs: PlanLeg[];
}

export interface PlanRequest {
  from: { lat: number; lon: number };
  to: { lat: number; lon: number };
  time?: number;
  arriveBy: boolean;
  maxWalkMeters: number;
  /** Left out = all. */
  carriers?: string[];
  kinds?: VehicleKind[];
}

export interface PlanResult {
  feedTime: number;
  itineraries: Itinerary[];
  walkingApproximate: boolean;
  /** Public sort criterion: `earliestArrival`, or `latestDeparture` with `arriveBy`. */
  ranking: string;
}
