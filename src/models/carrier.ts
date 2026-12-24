import type { VehicleKind } from './vehicle';

export interface CarrierCapabilities {
  /** `estimated`: the operator gives no position, ours is computed from the timetable and the last known delay. */
  positions: 'measured' | 'estimated';
  delays: boolean;
  alerts: boolean;
  crowding: boolean;
  body: boolean;
}

/** Everything the app knows about a transport company. It names none in its own code. */
export interface Carrier {
  id: string;
  name: string;
  shortName: string;
  color: string | null;
  textColor: string | null;
  region: string;
  kinds: VehicleKind[];
  website: string;
  languages: string[];
  capabilities: CarrierCapabilities;
  attribution: { text: string; url: string; license: string; datasetDate?: string | null };
  /** False while its timetable is not loaded. */
  available: boolean;
}

export type FeedKind = 'positions' | 'tripUpdates' | 'waitingTimes' | 'alerts';

export interface CarrierStatus {
  id: string;
  available: boolean;
  timetable?: { version: string; from: string; to: string } | null;
  feeds: { kind: FeedKind; feedTime?: number | null; fresh: boolean }[];
  vehicles: number;
}
