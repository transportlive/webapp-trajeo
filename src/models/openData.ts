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
