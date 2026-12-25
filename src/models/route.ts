import type { Alert } from './alert';
import type { Stop } from './stop';
import type { VehicleKind } from './vehicle';

export interface Route {
  index: number;
  id: string;
  /** Left out by servers of one network only. */
  carrierId?: string;
  shortName: string;
  longName: string;
  color: string | null;
  textColor: string | null;
  type: number;
  kind?: VehicleKind;
  /** Short place name that tells apart the lines of one carrier with the same number. */
  area?: string | null;
}

export interface RouteList {
  version: string;
  items: Route[];
}

export interface RouteDirection {
  directionId: number;
  headsign: string | null;
  /** Null when the carrier publishes none. */
  shape: string | null;
  stops: (Stop & { sequence: number })[];
}

/** Encoded polylines, the most used first. Empty when the carrier publishes none. */
export interface RouteShapes {
  routeId: string;
  shapes: string[];
}

export interface RouteDetail {
  feedTime: number;
  route: Route;
  directions: RouteDirection[];
  alerts: Alert[];
  liveVehicles: number;
}
