/** Level of detail and view geometry. The same numbers drive the layers and the scene. */

export interface View3D {
  /** [west, south, east, north] of the visible ground. */
  bbox: [number, number, number, number];
  center: { lat: number; lon: number };
  zoom: number;
  bearing: number;
  pitch: number;
  /** Height of the map on screen, in points. */
  height: number;
}

const RAD = Math.PI / 180;
/** 2D signs fade out and bodies fade in between these two zooms. */
export const FADE_START = 15.8;
export const FADE_END = 16.1;
const DETAIL_ZOOM = 17;
/** Above this number of vehicles the fittings are left out. */
const DETAIL_LIMIT = 30;
const TRUE_SIZE_ZOOM = 18;
const MAX_SCALE = 1.9;

export const shows3D = (enabled: boolean, zoom: number) => enabled && zoom >= FADE_START;

/** Bodies are a little too large when far, and exact from zoom 18. */
export function sizeFactor(zoom: number): number {
  const t = Math.max(0, Math.min(1, (TRUE_SIZE_ZOOM - zoom) / (TRUE_SIZE_ZOOM - 16)));
  // Steps of 0.02: heights are not rewritten at every camera frame.
  return Math.round((1 + (MAX_SCALE - 1) * t * t * (3 - 2 * t)) * 50) / 50;
}

export const detailFor = (zoom: number, vehicles: number): 'low' | 'high' =>
  zoom >= DETAIL_ZOOM && vehicles <= DETAIL_LIMIT ? 'high' : 'low';

export const metersPerPoint = (lat: number, zoom: number) => (40_030_174 * Math.cos(lat * RAD)) / (512 * 2 ** zoom);

/**
 * Ground point that appears on screen where a point `height` metres above
 * `lon`, `lat` does. Map symbols cannot be raised in either engine, so the
 * label is moved on the ground instead. Both engines use a vertical field of
 * view of 36.87 degrees, which puts the camera 1.5 map heights away.
 */
export function groundUnder(view: View3D, lon: number, lat: number, height: number, out: number[]): void {
  const distance = 1.5 * view.height * metersPerPoint(view.center.lat, view.zoom);
  const altitude = distance * Math.cos(view.pitch * RAD);
  const back = distance * Math.sin(view.pitch * RAD);
  const latPerMeter = 1 / (RAD * 6_371_000);
  const lonPerMeter = latPerMeter / Math.cos(view.center.lat * RAD);
  const cameraLon = view.center.lon - Math.sin(view.bearing * RAD) * back * lonPerMeter;
  const cameraLat = view.center.lat - Math.cos(view.bearing * RAD) * back * latPerMeter;
  const stretch = altitude / Math.max(altitude * 0.1, altitude - height);
  out[0] = cameraLon + (lon - cameraLon) * stretch;
  out[1] = cameraLat + (lat - cameraLat) * stretch;
}
