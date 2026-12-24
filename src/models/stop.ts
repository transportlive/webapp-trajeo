import type { Alert } from './alert';
import type { Route } from './route';
import type { VehicleKind } from './vehicle';

export interface Stop {
  id: string;
  carrierId?: string;
  name: string;
  lat: number;
  lon: number;
  kind: 'stop' | 'station';
  /** What stops there. */
  kinds?: VehicleKind[];
  parentId?: string | null;
  wheelchair: 0 | 1 | 2;
  platform?: string | null;
}

export interface StopDetail {
  feedTime: number;
  stop: Stop;
  platforms: Stop[];
  routes: Route[];
  alerts: Alert[];
}
