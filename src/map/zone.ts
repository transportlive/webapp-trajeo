import type { FeatureCollection } from 'geojson';
import type { LatLon } from '@/lib/geo';
import { distanceMeters } from '@/lib/geo';
import { EMPTY_COLLECTION } from './types';

/** Circle shown by the zone tool. */
export interface MapZone {
  center: LatLon;
  radiusMeters: number;
  /** The edge can be dragged. A radius of zero marks a single point. */
  editable: boolean;
}

const CORNERS = 72;
const METERS_PER_DEGREE = 111_195;

/** Point at a distance from the centre. The angle runs clockwise from north, in degrees. */
export function pointAround({ lat, lon }: LatLon, meters: number, angle: number): LatLon {
  const radians = (angle * Math.PI) / 180;
  const dLat = (meters * Math.cos(radians)) / METERS_PER_DEGREE;
  return { lat: lat + dLat, lon: lon + (meters * Math.sin(radians)) / (METERS_PER_DEGREE * Math.cos((lat * Math.PI) / 180)) };
}

const toPosition = ({ lat, lon }: LatLon): [number, number] => [lon, lat];

export function zoneFeatures(zone: MapZone | null): FeatureCollection {
  if (!zone) return EMPTY_COLLECTION;
  const { center, radiusMeters, editable } = zone;
  const ring = Array.from({ length: CORNERS + 1 }, (_, i) => toPosition(pointAround(center, radiusMeters, (i % CORNERS) * (360 / CORNERS))));
  const point = (kind: string, at: LatLon) => ({ type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: toPosition(at) }, properties: { kind } });
  return {
    type: 'FeatureCollection',
    features: [
      ...(radiusMeters > 0 ? [{ type: 'Feature' as const, geometry: { type: 'Polygon' as const, coordinates: [ring] }, properties: { kind: 'area' } }] : []),
      point('center', center),
      ...(editable ? [point('handle', pointAround(center, radiusMeters, 90))] : []),
    ],
  };
}

/** Distance between a point and the edge of the circle, metres. */
export const distanceToEdge = ({ center, radiusMeters }: MapZone, at: LatLon) =>
  Math.abs(distanceMeters(center.lat, center.lon, at.lat, at.lon) - radiusMeters);
