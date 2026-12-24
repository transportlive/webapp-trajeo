export interface Alert {
  id: string;
  carrierId?: string;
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
