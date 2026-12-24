import type { Bbox } from '@/lib/geo';

export interface Config {
  serverTime: number;
  feedMode: 'live' | 'replay';
  photosEnabled: boolean;
  /** The traffic layer, a beta, is offered. */
  trafficEnabled?: boolean;
  history: { retentionDays: number; stepSeconds: number; delayMinutes?: number };
  termsVersion: string;
  photoLicenseVersion: string;
  minimumAge: number;
  mapStyleUrl?: string | null;
  attribution: { text: string; url: string; license: string; datasetDate: string };
  /** Sent from version 1.1 on. */
  attributions?: Attribution[];
  /** First view of the map: west, south, east, north. */
  map?: { bounds: Bbox };
  timetable: { version: string; from: string; to: string };
}

export interface Attribution {
  /** `network:` and the id of a carrier, or `addresses`. */
  id?: string;
  text: string;
  url: string;
  license: string;
  datasetDate?: string;
}
