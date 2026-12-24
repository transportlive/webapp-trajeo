import type { Feature, FeatureCollection } from 'geojson';
import { stopFeature } from '@/features/mapScene';
import { strings } from '@/i18n';
import { buildPath, decodePolyline, pointAlongPath, projectOnPath } from '@/lib/geo';
import type { Detour, DetourWay } from '@/models/detour';

/** Vehicles went back to their line: nothing is left to draw. */
const isDrawn = ({ state }: { state: Detour['state'] }) => state !== 'over';

const line = (encoded: string, kind: string, id: string, state: Detour['state']): Feature => ({
  type: 'Feature',
  geometry: { type: 'LineString', coordinates: decodePolyline(encoded) },
  properties: { kind, detour: id, opacity: state === 'active' ? 1 : 0.55 },
});

/** Both directions often follow the same road. Drawn twice, the dashes of one fill the gaps of the other. */
const SAME_ROAD_METERS = 60;

function isBeside(encoded: string, drawn: string[]): boolean {
  const points = decodePolyline(encoded);
  return drawn.some((other) => {
    const line = decodePolyline(other);
    if (line.length < 2) return false;
    const path = buildPath(line);
    return points.every(([lon, lat]) => projectOnPath(path, lat, lon).offset <= SAME_ROAD_METERS);
  });
}

const distinct = (encoded: string[]) => encoded.reduce<string[]>((kept, item) => (isBeside(item, kept) ? kept : [...kept, item]), []);

/** Where the sign of a detour stands: halfway along the path. */
function signOf(detour: Detour, way: DetourWay): Feature | null {
  const points = decodePolyline(way.path);
  if (points.length < 2) return null;
  const path = buildPath(points);
  const { lat, lon } = pointAlongPath(path, path.cumulative[path.cumulative.length - 1] / 2);
  return {
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [lon, lat] },
    properties: { kind: 'detour-sign', detour: detour.id, name: strings.detour.title },
  };
}

/** `routeId` keeps the ways of one line only. */
export function detourFeatures(detours: Detour[], routeId: string | null = null): { lines: Feature[]; stops: Feature[] } {
  const lines: Feature[] = [];
  const signs: Feature[] = [];
  const stops: Feature[] = [];
  for (const detour of detours.filter(isDrawn)) {
    const ways = detour.ways.filter((way) => isDrawn(way) && (!routeId || way.lines.some((item) => item.routeId === routeId)));
    if (!ways.length) continue;
    // The part left out goes under the paths.
    lines.unshift(...distinct(ways.map((way) => way.skipped)).map((item) => line(item, 'detour-skipped', detour.id, detour.state)));
    lines.push(...distinct(ways.map((way) => way.path)).map((item) => line(item, 'detour-path', detour.id, detour.state)));
    signs.push(...[signOf(detour, ways[0])].filter((sign) => sign !== null));
    if (detour.state !== 'active') continue;
    stops.push(...detour.stops.filter((stop) => !routeId || stop.routeIds.includes(routeId)).map((stop) => stopFeature(stop, 'doubtful')));
  }
  return { lines: [...lines, ...signs], stops };
}

/** The same object when there is nothing to add: the map then keeps what it has. */
export function withFeatures(base: FeatureCollection, added: Feature[]): FeatureCollection {
  if (!added.length) return base;
  // A stop that is probably not served has one mark, not two.
  const ids = new Set(added.flatMap(({ properties }) => (properties?.state === 'doubtful' ? [properties.id] : [])));
  return { ...base, features: [...base.features.filter(({ properties }) => !ids.has(properties?.id)), ...added] };
}
