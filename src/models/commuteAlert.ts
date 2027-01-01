import type { VehicleKind } from './vehicle';

/** The switch of a commute, as it is sent. */
export interface CommuteRuleSettings {
  minutesBefore: number;
  /** Usual time, inside the commute. */
  departure: string;
  quiet: [string, string] | null;
  /** The names of the stops may be read on a locked screen. */
  showPlaces: boolean;
}

export interface CommuteDeparture {
  departure: number;
  arrival: number;
  kind: VehicleKind;
  carrierId: string;
  routeId: string;
  line: string;
  headsign: string;
}

export interface CommuteRule extends CommuteRuleSettings {
  commuteId: string;
  /** `silent`: the operator usually says it, but not at the moment. `notPublished`: it never does. */
  watch: 'on' | 'silent' | 'notPublished' | 'noDirect';
  next?: CommuteDeparture | null;
}

export interface WayStop {
  stopId: string;
  name: string;
  platform?: string | null;
}

export interface WayRide extends CommuteDeparture {
  tripId: string;
  from: WayStop;
  to: WayStop;
}

export interface Way {
  departure: number;
  arrival: number;
  transfers: number;
  walkMeters: number;
  /** Carriers that do not say, at least now, which trips are cancelled. */
  unconfirmed: string[];
  rides: WayRide[];
}

/** The usual departure of a day, which the operator cancelled. */
export interface CommuteAlert extends CommuteDeparture {
  id: string;
  commuteId: string;
  state: 'cancelled' | 'restored';
  /** The whole trip, or only one of the two stops. */
  reason: 'trip' | 'boarding' | 'alighting';
  from: string;
  to: string;
  /** The operator speaks at the moment. */
  fresh: boolean;
  nextState: 'found' | 'none' | 'pending';
  next?: Way | null;
  createdAt: number;
  updatedAt: number;
}
