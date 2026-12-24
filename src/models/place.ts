export interface GeoPlace {
  kind: 'address' | 'street' | 'place' | 'stop';
  label: string;
  municipality: string | null;
  postalCode: string | null;
  lat: number;
  lon: number;
  stopId?: string | null;
}
