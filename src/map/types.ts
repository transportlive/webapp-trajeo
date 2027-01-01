import type { FeatureCollection } from 'geojson';
import type { Bbox, LatLon } from '@/lib/geo';
import type { MapZone } from './zone';
import type { Palette, Scheme } from '@/theme/tokens';
import type { StyleSpecification } from '@maplibre/maplibre-gl-style-spec';

/** Type only: the 3D code is loaded on demand. */
export type Vehicle3DModule = typeof import('@/map/vehicle3d');

export interface MapView {
  bbox: Bbox;
  center: LatLon;
  zoom: number;
}

/** The camera at this very moment, for the 3D view. */
export interface MapCamera extends MapView {
  bearing: number;
  pitch: number;
  /** Height of the map, points. */
  height: number;
  /** Where `center` appears on screen. */
  anchor: { x: number; y: number };
}

export interface MapPress extends LatLon {
  /** Handles under the finger, nearest first. */
  vehicles: number[];
  stopId: string | null;
  detourId: string | null;
  /** Sections of the traffic layer, nearest first. */
  sections: number[];
}

export interface MapPadding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface MapOverlays {
  lines: FeatureCollection;
  stops: FeatureCollection;
  user: FeatureCollection;
  traffic: FeatureCollection;
}

export interface LiveMapProps {
  mapStyle: StyleSpecification;
  palette: Palette;
  scheme: Scheme;
  /** Set while the 3D view is on. */
  three: Vehicle3DModule | null;
  /** `padding`: what covers the map, so that the area is centred in what is left. */
  initialView: { center: LatLon; zoom: number } | { bbox: Bbox; padding?: MapPadding };
  overlays: MapOverlays;
  zone: MapZone | null;
  /** Factor applied to the signs, follows the system text size. */
  signScale: number;
  accessibilityLabel: string;
  onViewChange: (view: MapView) => void;
  /** The user moved the map by hand: stop following. */
  onUserMove: () => void;
  /** Called at each step of a camera movement, in 3D only. */
  onCameraStep: () => void;
  /** Radius asked by dragging the handle of the zone, in metres. */
  onZoneDrag: (radiusMeters: number, done: boolean) => void;
  onPress: (press: MapPress) => void;
  onLongPress: (point: LatLon) => void;
  ref?: React.Ref<LiveMapHandle>;
}

/** Imperative on purpose: vehicle positions never go through React state. */
export interface LiveMapHandle {
  setVehicles: (data: FeatureCollection) => void;
  setVehicles3D: (data: FeatureCollection) => void;
  camera: () => MapCamera | null;
  /** One step of the camera that follows a vehicle in 3D. */
  jumpTo: (camera: { center: LatLon; bearing: number; pitch: number; zoom: number }, padding: MapPadding) => void;
  moveTo: (target: LatLon & { zoom?: number; padding?: MapPadding; durationMs: number; linear?: boolean; pitch?: number; bearing?: number }) => void;
  fitBounds: (bbox: Bbox, padding: MapPadding, durationMs: number) => void;
  zoomBy: (delta: number) => void;
}

/** Around the finger, points. */
export const HIT_RADIUS = 24;
export const MAX_ZOOM = 18;
/** One more, and the tilted camera would go down among the roofs. */
export const MAX_ZOOM_3D = 19;

export const EMPTY_COLLECTION: FeatureCollection = { type: 'FeatureCollection', features: [] };
