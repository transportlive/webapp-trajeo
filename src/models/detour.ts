import type { Bbox } from '@/lib/geo';

/** `unknown`: nobody passed for a long time. It is not a return to normal. */
export type DetourState = 'active' | 'ending' | 'unknown' | 'over';

/** One way around, in one direction. */
export interface DetourWay {
  state: DetourState;
  /** Encoded polylines, in the order of travel. */
  path: string;
  skipped: string;
  lines: { routeId: string; direction: number; headsign: string }[];
}

export interface DetourStop {
  id: string;
  name: string;
  lat: number;
  lon: number;
  routeIds: string[];
}

/** The words of the operator. */
export interface DetourNotice {
  alertId: string;
  carrierId: string;
  header: string;
  language?: string;
  description: string;
  url: string | null;
  /** It names a stop of this very place. */
  samePlace: boolean;
}

/** What one trip leaves out, when the question named it. */
export interface DetourPassage {
  tripId: string;
  afterStopId: string | null;
  beforeStopId: string | null;
  missedStopIds: string[];
}

/** Observed by the server: several vehicles left their line at the same place. */
export interface Detour {
  id: string;
  /** Made by a development tool. */
  demo: boolean;
  state: DetourState;
  confidence: 'high' | 'medium';
  since: number;
  lastSeen: number;
  ended: number | null;
  vehicles: number;
  bounds: Bbox;
  ways: DetourWay[];
  stops: DetourStop[];
  notices: DetourNotice[];
  passages?: DetourPassage[];
}

/** Only announced: the vehicles of this operator cannot be observed. */
export interface AnnouncedDetour {
  notice: DetourNotice;
  since: number | null;
  routeIds: string[];
  stops: DetourStop[];
}

export interface DetourList {
  detours: Detour[];
  announced: AnnouncedDetour[];
}
