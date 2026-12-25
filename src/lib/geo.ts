export interface LatLon {
  lat: number;
  lon: number;
}

/** [west, south, east, north] */
export type Bbox = [number, number, number, number];

const EARTH_RADIUS_M = 6_371_000;
const RAD = Math.PI / 180;

/** Equirectangular distance: accurate to well under 0.1 % at the scale of Belgium. */
export function distanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const x = (lon2 - lon1) * RAD * Math.cos(((lat1 + lat2) / 2) * RAD);
  const y = (lat2 - lat1) * RAD;
  return Math.sqrt(x * x + y * y) * EARTH_RADIUS_M;
}

export function bearingDegrees(from: LatLon, to: LatLon): number {
  const x = (to.lon - from.lon) * Math.cos(((from.lat + to.lat) / 2) * RAD);
  const y = to.lat - from.lat;
  return (Math.atan2(x, y) / RAD + 360) % 360;
}

export function padBbox([west, south, east, north]: Bbox, ratio: number): Bbox {
  const dx = (east - west) * ratio;
  const dy = (north - south) * ratio;
  return [
    Math.max(-180, west - dx),
    Math.max(-85, south - dy),
    Math.min(180, east + dx),
    Math.min(85, north + dy),
  ];
}

export function bboxContains(outer: Bbox, inner: Bbox): boolean {
  return outer[0] <= inner[0] && outer[1] <= inner[1] && outer[2] >= inner[2] && outer[3] >= inner[3];
}

/** The part of `box` inside `limits`. Without a common part, its sides are reversed and its area is zero. */
export const clipBbox = (box: Bbox, limits: Bbox): Bbox => [
  Math.max(box[0], limits[0]),
  Math.max(box[1], limits[1]),
  Math.min(box[2], limits[2]),
  Math.min(box[3], limits[3]),
];

export const joinBbox = (a: Bbox, b: Bbox): Bbox => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];

export function bboxArea([west, south, east, north]: Bbox): number {
  return Math.max(0, east - west) * Math.max(0, north - south);
}

export function bboxAround({ lat, lon }: LatLon, meters: number): Bbox {
  const dLat = meters / 111_320;
  const dLon = dLat / Math.cos(lat * RAD);
  return [lon - dLon, lat - dLat, lon + dLon, lat + dLat];
}

export function bboxOf(points: LatLon[]): Bbox | null {
  if (points.length === 0) return null;
  let [west, south, east, north] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { lat, lon } of points) {
    west = Math.min(west, lon);
    east = Math.max(east, lon);
    south = Math.min(south, lat);
    north = Math.max(north, lat);
  }
  return [west, south, east, north];
}

const GRID = 0.01;

/**
 * Widens an area to a grid of about 1 km. A box drawn around the user has the
 * user at its centre: sent as it is, it would give away the exact position.
 */
export function coarseBbox([west, south, east, north]: Bbox): Bbox {
  const snap = (value: number, round: (value: number) => number) => Number((round(Number((value / GRID).toFixed(6))) * GRID).toFixed(2));
  return [snap(west, Math.floor), snap(south, Math.floor), snap(east, Math.ceil), snap(north, Math.ceil)];
}

export const formatBbox = (bbox: Bbox) => coarseBbox(bbox).join(',');

/** Google encoded polyline, precision 5, to [lon, lat] pairs. */
export function decodePolyline(encoded: string): [number, number][] {
  const points: [number, number][] = [];
  let index = 0;
  let lat = 0;
  let lon = 0;
  const next = () => {
    let result = 0;
    let shift = 0;
    let byte: number;
    do {
      if (index >= encoded.length) throw new Error('truncated polyline');
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    return result & 1 ? ~(result >> 1) : result >> 1;
  };
  while (index < encoded.length) {
    lat += next();
    lon += next();
    points.push([lon / 1e5, lat / 1e5]);
  }
  return points;
}

/** Polyline with cumulative distances, used to slide a bus along its street. */
export interface ShapePath {
  points: [number, number][];
  cumulative: Float64Array;
}

export function buildPath(points: [number, number][]): ShapePath {
  const cumulative = new Float64Array(points.length);
  for (let i = 1; i < points.length; i++) {
    const [lon1, lat1] = points[i - 1];
    const [lon2, lat2] = points[i];
    cumulative[i] = cumulative[i - 1] + distanceMeters(lat1, lon1, lat2, lon2);
  }
  return { points, cumulative };
}

export interface Projection {
  /** Distance along the path, metres. */
  along: number;
  /** Distance from the path, metres. */
  offset: number;
}

/** Read for every vehicle at every fix: no object and no square root until the end. */
export function projectOnPath(path: ShapePath, lat: number, lon: number): Projection {
  const k = Math.cos(lat * RAD);
  const { points, cumulative } = path;
  let nearestSq = Infinity;
  let nearest = 1;
  let nearestRatio = 0;
  let bx = (points[0][0] - lon) * k;
  let by = points[0][1] - lat;
  for (let i = 1; i < points.length; i++) {
    const ax = bx;
    const ay = by;
    bx = (points[i][0] - lon) * k;
    by = points[i][1] - lat;
    // Both ends on the same side, further than the best: the segment cannot be nearer.
    const away = ax > 0 && bx > 0 ? Math.min(ax, bx) : ax < 0 && bx < 0 ? Math.max(ax, bx) : 0;
    if (away * away >= nearestSq) continue;
    const dx = bx - ax;
    const dy = by - ay;
    const lengthSq = dx * dx + dy * dy;
    const ratio = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lengthSq));
    const x = ax + ratio * dx;
    const y = ay + ratio * dy;
    const sq = x * x + y * y;
    if (sq >= nearestSq) continue;
    nearestSq = sq;
    nearest = i;
    nearestRatio = ratio;
  }
  if (nearestSq === Infinity) return { along: 0, offset: Infinity };
  return {
    along: cumulative[nearest - 1] + nearestRatio * (cumulative[nearest] - cumulative[nearest - 1]),
    offset: Math.sqrt(nearestSq) * RAD * EARTH_RADIUS_M,
  };
}

export function pointAlongPath(path: ShapePath, along: number): LatLon {
  const { points, cumulative } = path;
  let low = 0;
  let high = cumulative.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (cumulative[middle] <= along) low = middle;
    else high = middle;
  }
  const span = cumulative[high] - cumulative[low];
  const ratio = span === 0 ? 0 : Math.max(0, Math.min(1, (along - cumulative[low]) / span));
  const [lon1, lat1] = points[low];
  const [lon2, lat2] = points[high];
  return { lat: lat1 + (lat2 - lat1) * ratio, lon: lon1 + (lon2 - lon1) * ratio };
}

/** Course of a line or of a ride: the published shape, else straight from stop to stop. */
export const courseOf = ({ shape, stops }: { shape: string | null; stops: LatLon[] }): [number, number][] =>
  shape ? decodePolyline(shape) : stops.map(({ lat, lon }): [number, number] => [lon, lat]);
