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
