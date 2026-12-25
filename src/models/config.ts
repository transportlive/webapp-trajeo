import type { Bbox } from '@/lib/geo';

export interface Config {
  serverTime: number;
  feedMode: 'live' | 'replay';
  photosEnabled: boolean;
  /** The traffic layer, a beta, is offered. */
  trafficEnabled?: boolean;
  /** The service can send a link by e-mail. */
  mailEnabled?: boolean;
  history: { retentionDays: number; stepSeconds: number; delayMinutes?: number };
  termsVersion: string;
  photoLicenseVersion: string;
  minimumAge: number;
  mapStyleUrl?: string | null;
  /** Key that a browser needs to receive notifications. Null: none are sent there. */
  webPushKey?: string | null;
  attribution: { text: string; url: string; license: string; datasetDate: string };
  /** Sent from version 1.1 on. */
  attributions?: Attribution[];
  /** First view of the map: west, south, east, north. */
  map?: { bounds: Bbox };
  timetable: { version: string; from: string; to: string };
  /** One entry per carrier with measured positions. Changes while the service runs. */
  refresh?: CarrierPace[];
}

export interface CarrierPace {
  carrierId: string;
  /** Usual time between two readings now. Null when it is not read at the moment. */
  positionsSeconds?: number | null;
}

export interface Attribution {
  /** `network:` and the id of a carrier, or `addresses`. */
  id?: string;
  text: string;
  url: string;
  license: string;
  datasetDate?: string;
}
