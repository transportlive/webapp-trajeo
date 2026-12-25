/** What the operator says of a line today, in numbers. */
export interface Disruption {
  routeId: string;
  alerts: number;
  cancelled: number;
}
