import type { Bbox } from '@/lib/geo';

/** Rectangle in pixels, from the top left corner of the map. */
export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Covered {
  width: number;
  height: number;
  /** Parts of the map hidden under the sheet, the status card or the buttons. */
  rects: Rect[];
}

const RAD = Math.PI / 180;
const mercatorY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));

/** Ground shown by a flat map of this size, before the map itself exists. */
export function bboxOfView({ lat, lon }: { lat: number; lon: number }, zoom: number, width: number, height: number): Bbox {
  const world = 512 * 2 ** zoom;
  const halfLon = (width / 2 / world) * 360;
  const halfY = (height / 2 / world) * 2 * Math.PI;
  const latitude = (y: number) => (Math.atan(Math.exp(y)) * 360) / Math.PI - 90;
  const y = mercatorY(lat);
  return [lon - halfLon, latitude(y - halfY), lon + halfLon, latitude(y + halfY)];
}

/** What is needed to know where a point of the ground appears once the map is tilted or turned. */
export interface TiltedView {
  center: { lat: number; lon: number };
  zoom: number;
  bearing: number;
  pitch: number;
  /** Height of the map, points. */
  height: number;
  /** Where `center` appears on screen. */
  anchor: { x: number; y: number };
}

/**
 * Screen position of a ground point. Both map engines use a vertical field of view of 36.87
 * degrees, which puts the camera 1.5 map heights away from the centre.
 */
export function groundProjector(view: TiltedView): (lat: number, lon: number) => { x: number; y: number } | null {
  const world = 512 * 2 ** view.zoom;
  const centerY = mercatorY(view.center.lat);
  const [sinB, cosB] = [Math.sin(view.bearing * RAD), Math.cos(view.bearing * RAD)];
  const [sinP, cosP] = [Math.sin(view.pitch * RAD), Math.cos(view.pitch * RAD)];
  const distance = 1.5 * view.height;
  return (lat, lon) => {
    const east = ((lon - view.center.lon) / 360) * world;
    const south = ((centerY - mercatorY(lat)) / (2 * Math.PI)) * world;
    const y = south * cosB - east * sinB;
    const depth = distance - y * sinP;
    if (depth <= 0) return null;
    const scale = distance / depth;
    return { x: view.anchor.x + (east * cosB + south * sinB) * scale, y: view.anchor.y + y * cosP * scale };
  };
}

/** The same test as `sightTest`, for a map that is tilted or turned. */
export function tiltedSightTest(view: TiltedView, { width, height, rects }: Covered): (lat: number, lon: number) => boolean {
  const project = groundProjector(view);
  return (lat, lon) => {
    const point = project(lat, lon);
    if (!point || point.x < 0 || point.y < 0 || point.x > width || point.y > height) return false;
    return !rects.some((rect) => point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom);
  };
}

/** Tells whether a point of the flat map is really in sight. The view is then a plain rectangle. */
export function sightTest([west, south, east, north]: Bbox, covered: Covered | null): (lat: number, lon: number) => boolean {
  const inside = (lat: number, lon: number) => lon >= west && lon <= east && lat >= south && lat <= north;
  if (!covered || covered.rects.length === 0 || covered.width <= 0 || covered.height <= 0) return inside;
  const top = mercatorY(north);
  const scaleX = covered.width / (east - west);
  const scaleY = covered.height / (top - mercatorY(south));
  return (lat, lon) => {
    if (!inside(lat, lon)) return false;
    const x = (lon - west) * scaleX;
    const y = (top - mercatorY(lat)) * scaleY;
    return !covered.rects.some((rect) => x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom);
  };
}
