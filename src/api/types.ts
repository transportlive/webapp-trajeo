/**
 * Types of docs/api-contract.md ("Exact response shapes") in the backend repository. Fields added by version 1.1 are optional: an older server does not send them.
 */

export type CrowdingLevel = 0 | 1 | 2 | 3;
export type VehicleKind = 'bus' | 'metro' | 'tram';
export type BusBody = 'unknown' | 'standard' | 'articulated' | 'midi';

export interface Route {
  index: number;
  id: string;
  shortName: string;
  longName: string;
  color: string | null;
  textColor: string | null;
  type: number;
  kind?: VehicleKind;
}

export interface RouteList {
  version: string;
  items: Route[];
}

export interface Stop {
  id: string;
  name: string;
  lat: number;
  lon: number;
  kind: 'stop' | 'station';
  parentId?: string | null;
  wheelchair: 0 | 1 | 2;
  platform?: string | null;
}

export interface Alert {
  id: string;
  header: string;
  description: string;
  url?: string | null;
  cause: number;
  effect: number;
  active: boolean;
  periods: { start?: number | null; end?: number | null }[];
  routeIds: string[];
  stopIds: string[];
  tripIds: string[];
}

export interface Page<T> {
  items: T[];
  nextCursor?: string | null;
}

export type FeedList<T> = Page<T> & { feedTime: number };

export interface Vehicle {
  handle: number;
  routeId: string | null;
  tripId: string;
  headsign: string | null;
  lat: number;
  lon: number;
  bearing: number | null;
  speedKmh: number | null;
  delay: number | null;
  crowding: CrowdingLevel;
  atStop: boolean;
  stale: boolean;
  positionTime: number;
}

export interface Crowding {
  level: CrowdingLevel;
  reports: number;
  updatedAt: number | null;
  mixed?: boolean;
  /** Reported full, but by too few independent riders. The level is then 2. */
  fullToConfirm?: boolean;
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
  kind?: VehicleKind;
  body?: { value: BusBody; reports: number };
  crowding: Crowding;
  directionId: number | null;
  startDate: string;
  nextStops: NextStop[];
  shape: string | null;
  feedTime: number;
}

export interface RouteDirection {
  directionId: number;
  headsign: string | null;
  shape: string;
  stops: (Stop & { sequence: number })[];
}

export interface RouteDetail {
  feedTime: number;
  route: Route;
  directions: RouteDirection[];
  alerts: Alert[];
  liveVehicles: number;
}

export interface StopDetail {
  feedTime: number;
  stop: Stop;
  platforms: Stop[];
  routes: Route[];
  alerts: Alert[];
}

export interface Departure {
  routeId: string;
  tripId: string;
  headsign: string | null;
  scheduled: number;
  expected: number | null;
  cancelled: boolean;
  live: boolean;
  vehicleHandle: number | null;
  stopId: string;
}

export interface SearchResult {
  routes: Route[];
  stops: Stop[];
}

export interface Config {
  serverTime: number;
  feedMode: 'live' | 'replay';
  photosEnabled: boolean;
  history: { retentionDays: number; stepSeconds: number; delayMinutes?: number };
  termsVersion: string;
  photoLicenseVersion: string;
  minimumAge: number;
  mapStyleUrl?: string | null;
  attribution: { text: string; url: string; license: string; datasetDate: string };
  /** Sent from version 1.1 on. */
  attributions?: Attribution[];
  timetable: { version: string; from: string; to: string };
}

/**
 * Who can be watched moving in the past: every bus of a circle, only the general map, or nobody.
 * The statistics do not depend on it.
 */
export type FilmMode = 'all' | 'general' | 'none';

export interface HistoryRange {
  from: number;
  to: number;
  stepSeconds: number;
  demo?: boolean;
  /** Left out by servers that have only known `all`. */
  film?: FilmMode;
}

export interface PlanPlace {
  name?: string | null;
  stopId?: string | null;
  lat: number;
  lon: number;
}

export interface PlanLeg {
  mode: 'walk' | 'bus';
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
  legs: PlanLeg[];
}

export interface PlanRequest {
  from: { lat: number; lon: number };
  to: { lat: number; lon: number };
  time?: number;
  arriveBy: boolean;
  maxWalkMeters: number;
}

export interface PlanResult {
  feedTime: number;
  itineraries: Itinerary[];
  walkingApproximate: boolean;
  /** Public sort criterion: `earliestArrival`, or `latestDeparture` with `arriveBy`. */
  ranking: string;
}

export interface User {
  id: string;
  email: string;
  displayName: string;
  role: 'user' | 'moderator';
  createdAt: number;
  termsVersion: string;
  gamification: boolean;
}

export interface AuthResult {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: User;
}

export interface Notify {
  alerts: boolean;
  delayMinutes: number | null;
  /** 1 = Monday. */
  days: number[];
  from: string | null;
  to: string | null;
}

export type FollowKind = 'route' | 'stop';

export interface Favorite {
  kind: FollowKind;
  id: string;
  notify: Notify;
  createdAt: number;
}

export interface CrowdingReceipt {
  vehicleHandle: number;
  crowding: Crowding;
  positionChecked: boolean;
}

export interface BodyReceipt {
  vehicleHandle: number;
  body: { value: BusBody; reports: number };
  positionChecked?: boolean;
}

export interface Photo {
  id: string;
  routeId: string;
  vehicleModel?: string | null;
  month: string;
  credit: string;
  url: string;
  thumbUrl: string;
}

export interface OwnPhoto extends Photo {
  status: 'pending' | 'approved' | 'rejected' | 'removed';
  reason?: string | null;
}

export interface Notice {
  noticeId: string;
  photoId: string;
  status: 'open' | 'decided';
  receivedAt: number;
  decision?: 'remove' | 'keep' | null;
  reason?: string | null;
  decidedAt?: number | null;
}

export type LevelKey = 'passenger' | 'regular' | 'landmark' | 'connector' | 'lookout';

export interface Progress {
  points: number;
  level: LevelKey;
  nextLevelAt?: number | null;
  badges: string[];
}

export interface TicketOptions {
  officialOnly: boolean;
  notice: string;
  purchase: { website: string; ios?: string | null; android?: string | null };
  products: { name: string; network: string; priceCents: number; validFrom: string; validTo?: string | null }[];
  source: string;
  sourceDate: string;
}

export interface OpenStats {
  feedTime: number;
  vehicles: number;
  measured: number;
  onTime: number;
  late: number;
  early: number;
  onTimeDefinitionSeconds: number;
  cancelledTrips: number;
  activeRoutes: number;
}

export interface Dataset {
  id: string;
  /** Stable key, for the texts of the app. */
  kind?: string;
  title: string;
  period: string;
  format: string;
  bytes: number;
  updatedAt: number;
  url: string;
  license: string;
  attribution: string;
  method: string;
}

// --- Added by version 1.1 of the contract. ---

export interface Attribution {
  /** `network` or `addresses`. */
  id?: string;
  text: string;
  url: string;
  license: string;
  datasetDate?: string;
}

export interface GeoPlace {
  kind: 'address' | 'street' | 'place' | 'stop';
  label: string;
  municipality: string | null;
  postalCode: string | null;
  lat: number;
  lon: number;
  stopId?: string | null;
}

export interface ZoneRequest {
  center: { lat: number; lon: number };
  radiusMeters: number;
  from: number;
  to: number;
  routes?: string[];
}

export interface Coverage {
  from: number;
  to: number;
  /** 0 to 1: part of the period that was really recorded. */
  observedShare: number;
}

export interface RouteDelay {
  routeId: string;
  passages: number;
  medianDelay: number | null;
  p90Delay: number | null;
  onTimeShare: number | null;
}

/**
 * An hour or a day missing from a list was not recorded. One without a number was, with fewer
 * than 5 passages. The numbers are rounded: they do not add up to the total.
 */
export interface HourCount {
  /** Hour of the day in Brussels, 0 to 23, summed over the period. */
  hour: number;
  /** A multiple of 5. Null: fewer than 5, zero included. */
  count: number | null;
  /** Not sent by every server. */
  medianDelay?: number | null;
}

export interface DayCount {
  date: string;
  /** A multiple of 5. Null: fewer than 5, zero included. */
  passages: number | null;
  medianDelay: number | null;
  /** 0 to 1, part of this day that was recorded, counted inside the period asked for. */
  observedShare?: number | null;
}

/** Circle and hours that were really counted, after rounding by the server. */
export interface ZoneArea {
  center: { lat: number; lon: number };
  radiusMeters: number;
  from: number;
  to: number;
}

export interface ZoneHistory {
  /** The figures come from a recorded sample or a made-up history. */
  demo?: boolean;
  /** Left out by servers that do not round the question. */
  zone?: ZoneArea;
  coverage: Coverage;
  /** A multiple of 5. Null: fewer than 5, zero included. */
  passages: number | null;
  medianDelay?: number | null;
  vehiclesPerHour: HourCount[];
  routes: RouteDelay[];
  days: DayCount[];
}

export interface Zone {
  id: string;
  name: string;
  center: { lat: number; lon: number };
  radiusMeters: number;
}

export interface Commute {
  id: string;
  name: string;
  fromStopId: string;
  toStopId: string;
  /** Empty means every line between the two stops. */
  routeIds: string[];
  /** 1 = Monday. */
  days: number[];
  between: [string, string];
}

/** Exactly the parameter of each type. */
export interface WidgetParams {
  routePunctuality: { routeId: string };
  routeByHour: { routeId: string };
  stopReliability: { stopId: string };
  commute: { commuteId: string };
  zoneActivity: { zoneId: string };
  crowdingByHour: { routeId: string };
  /** The followed lines of the account. */
  disruptions: Record<string, never>;
  contributions: Record<string, never>;
}

/** What `data` holds for each type. */
export interface WidgetData {
  routePunctuality: {
    onTimeShare: number | null;
    networkOnTimeShare: number | null;
    days: { date: string; passages: number; onTimeShare: number | null; networkOnTimeShare: number | null; observedShare?: number | null }[];
  };
  routeByHour: { hours: { hour: number; passages: number; medianDelay: number | null; p90Delay: number | null }[] };
  stopReliability: { medianDelay: number | null; p90Delay: number | null; onTimeShare: number | null; routes: RouteDelay[] };
  commute: {
    usualDelay: number | null;
    cancelledShare: number | null;
    /** Brussels time, "07:42". */
    departureFor90: string | null;
    arriveBy: string | null;
    departureRouteId?: string | null;
    /** Days on which this departure was measured, over the last 30. */
    departureSample?: number | null;
    /** Share of them that arrived by `arriveBy`. */
    departureOnTimeShare?: number | null;
    /** Day whose timetable was read. */
    departureDate?: string | null;
  };
  zoneActivity: { zone?: ZoneArea; passages: number | null; medianDelay: number | null; hours: HourCount[]; days: DayCount[] };
  crowdingByHour: { hours: { hour: number; reports: number; seats: number; standing: number; full: number }[] };
  disruptions: { cancelled: number; alerts: number; routes: { routeId: string; cancelled: number; alerts: number }[] };
  contributions: { reports: number; confirmed: number; confirmations: number; points: number };
}

export type WidgetType = keyof WidgetParams;

export interface Widget {
  id: string;
  type: WidgetType;
  params: Record<string, string>;
}

export interface WidgetResult {
  id: string;
  type: WidgetType;
  coverage: Coverage | null;
  /** Number of passages, or of reports, behind the figures. */
  sample: number;
  /** Null under the threshold, except for alerts in force. */
  data: unknown;
}

export type DashboardPeriod = '7d' | '30d' | '12m';

export interface DashboardData {
  feedTime: number;
  demo: boolean;
  widgets: WidgetResult[];
}
