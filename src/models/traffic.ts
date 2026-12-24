export type TrafficState = 'free' | 'slow' | 'jammed';

/** One direction of a street, as the buses found it. A street that is not in the list is unknown, never free. */
export interface TrafficSection {
  /** Changes with the timetable. */
  id: number;
  state: TrafficState;
  /** Encoded polyline, in the direction of the buses. */
  line: string;
  /** Times slower than normal, to the nearest half. 4 is "4 or more". */
  ratio: number;
  trips: number;
  minutes: number;
  /** What normal is: the usual time of the buses here at such an hour, or the timetable until that is learnt. */
  reference: 'usual' | 'timetable';
  /** Stops at both ends. */
  from?: string;
  to?: string;
}

export interface TrafficView {
  /** Null before the first computation. */
  time: number | null;
  /** Computed from a recording. */
  demo: boolean;
  windowMinutes: number;
  /** Metres, each direction apart. */
  area: { servedMeters: number; freeMeters: number; slowMeters: number; jammedMeters: number };
  items: TrafficSection[];
}
