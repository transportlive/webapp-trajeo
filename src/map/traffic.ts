import type { Feature, FeatureCollection, Position } from 'geojson';
import { buildPath, decodePolyline, projectOnPath } from '@/lib/geo';
import type { TrafficSection } from '@/models/traffic';
import type { Palette } from '@/theme/tokens';

/** From further away, sections of a few hundred metres are only dots. */
export const TRAFFIC_MIN_ZOOM = 11;
export const TRAFFIC_LAYERS = ['traffic-core'];
/** Both directions of a crossing. */
const MAX_TOUCHED = 4;

/** Thickness at the street level. Told apart without the colours. */
export const TRAFFIC_WIDTHS = { free: 3, slow: 5.5, jammed: 9 };
export const trafficColor = (palette: Palette) => ({ free: palette.trafficFree, slow: palette.trafficSlow, jammed: palette.trafficJammed });

const byState = (values: { free: unknown; slow: unknown; jammed: unknown }) => ['match', ['get', 'state'], 'jammed', values.jammed, 'slow', values.slow, values.free];

/** On the right of the street, where the buses drive: each direction has its own line. */
export function buildTrafficLayers(palette: Palette) {
  const { free, slow, jammed } = TRAFFIC_WIDTHS;
  const width = (more: number) => [
    'interpolate', ['linear'], ['zoom'],
    11, byState({ free: free * 0.5 + more, slow: slow * 0.5 + more, jammed: jammed * 0.5 + more }),
    15, byState({ free: free + more, slow: slow + more, jammed: jammed + more }),
  ];
  const offset = ['interpolate', ['linear'], ['zoom'], 11, 1.5, 15, 5, 18, 10];
  const layout = { 'line-join': 'round', 'line-cap': 'butt', 'line-sort-key': byState({ free: 0, slow: 1, jammed: 2 }) };
  return [
    { id: 'traffic-casing', type: 'line', layout, paint: { 'line-color': palette.raised, 'line-width': width(2), 'line-offset': offset } },
    { id: 'traffic-core', type: 'line', layout, paint: { 'line-color': byState(trafficColor(palette)), 'line-width': width(0), 'line-offset': offset } },
    {
      id: 'traffic-dashes',
      type: 'line',
      filter: ['==', ['get', 'state'], 'jammed'],
      layout,
      paint: { 'line-color': palette.raised, 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 1, 15, 2.5], 'line-offset': offset, 'line-dasharray': [2, 2] },
    },
  ];
}

export function trafficFeatures(items: TrafficSection[]): FeatureCollection {
  const feature = ({ id, state, line }: TrafficSection): Feature => ({
    type: 'Feature',
    geometry: { type: 'LineString', coordinates: decodePolyline(line) },
    properties: { id, state },
  });
  return { type: 'FeatureCollection', features: items.map(feature) };
}

/** Ids of the sections under the finger, nearest first. The map cuts them at its tiles: one may come in pieces. */
export function touchedSections(features: Feature[], { lat, lon }: { lat: number; lon: number }): number[] {
  const distances = new Map<number, number>();
  for (const { geometry, properties } of features) {
    const parts = geometry.type === 'LineString' ? [geometry.coordinates] : geometry.type === 'MultiLineString' ? geometry.coordinates : [];
    const offsets = parts.map((part: Position[]) => projectOnPath(buildPath(part as [number, number][]), lat, lon).offset);
    const id = Number(properties?.id);
    distances.set(id, Math.min(distances.get(id) ?? Infinity, ...offsets));
  }
  return [...distances].sort(([, a], [, b]) => a - b).slice(0, MAX_TOUCHED).map(([id]) => id);
}
