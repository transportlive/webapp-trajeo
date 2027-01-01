import type { Departure } from './departure';
import type { Route } from './route';
import type { Television } from './television';
import type { VehicleKind } from './vehicle';

export type BoardTheme = 'auto' | 'light' | 'dark';
/** `turns`: each language in turn, on the same screen. */
export type BoardLanguage = 'fr' | 'nl' | 'en' | 'turns';
export type BoardWidget = 'vehicles' | 'delays' | 'cancelled' | 'detours' | 'alerts' | 'departures' | 'punctuality';

export interface BoardArea {
  name: string;
  lat: number;
  lon: number;
  radiusMeters: number;
}

export interface DeparturesContent {
  type: 'departures';
  place: { type: 'stops'; stopIds: string[] } | ({ type: 'area' } & BoardArea);
  /** Empty: every line there. */
  routeIds: string[];
  kinds: VehicleKind[];
  theme: BoardTheme;
  /** Left out by an older server: French. */
  language?: BoardLanguage;
}

export interface WatchContent {
  type: 'watch';
  carriers: string[];
  routeIds: string[];
  /** Where the next departures are shown. */
  stopIds: string[];
  /** A depot is one of these: a named place, its radius, and the lines that were picked. */
  area: BoardArea | null;
  widgets: BoardWidget[];
  theme: BoardTheme;
  /** Left out by an older server: French. */
  language?: BoardLanguage;
}

export type BoardContent = DeparturesContent | WatchContent;

export interface Board {
  id: string;
  name: string;
  content: BoardContent;
  createdAt: number;
  updatedAt: number;
  link: {
    createdAt: number;
    lastUsedDate: string | null;
    /** A screen shows it now. */
    on: boolean;
  } | null;
  /** Connected with a code, each on its own. */
  televisions: Television[];
}

export interface BoardList {
  items: Board[];
  limit: number;
}

/** The only answer that holds the secret. It never goes in the shared cache nor in a store. */
export interface NewBoardLink {
  secret: string;
  board: Board;
}

export interface Punctuality {
  carrierId: string | null;
  routeId: string | null;
  from: string;
  to: string;
  onTimeShare: number | null;
  medianDelay: number | null;
}

/** What a screen draws, with the lines and the stops that it names. A part that was not asked for is left out. */
export interface BoardData {
  type: BoardContent['type'];
  time: number;
  feedTime: number;
  demo: boolean;
  silentCarriers: string[];
  missing: number;
  lines: Route[];
  stops: { id: string; name: string; distanceMeters: number | null }[];
  departures?: Departure[];
  vehicles?: { total: number; estimated: number; near: number | null; byCarrier: { carrierId: string; vehicles: number }[] };
  delays?: {
    known: number;
    early: number;
    onTime: number;
    late: number;
    veryLate: number;
    lines: { routeId: string; vehicles: number; late: number; medianDelay: number }[];
  };
  cancelled?: { count: number; items: { routeId: string; headsign: string; from: string; scheduled: number }[] };
  detours?: { count: number; items: { id: string; since: number; routeIds: string[]; missedStops: string[]; missedCount: number }[] };
  alerts?: { count: number; items: { id: string; carrierId: string; header: string; language?: string; headers?: Record<string, string>; routeIds: string[] }[] };
  punctuality?: Punctuality[];
}

export interface ShownBoard {
  name: string;
  theme: BoardTheme;
  /** Left out by an older server: French. */
  language?: BoardLanguage;
  data: BoardData;
}
