import type { LayerSpecification } from '@maplibre/maplibre-gl-style-spec';
import type { Palette } from '@/theme/tokens';
import { onSign } from '@/theme/tokens';
import { buildTrafficLayers } from './traffic';
import { detourLayers } from './detourLayers';

export const SOURCES = { lines: 'app-lines', stops: 'app-stops', user: 'app-user', zone: 'app-zone', traffic: 'app-traffic', vehicles: 'app-vehicles' } as const;
export const VEHICLE_LAYERS = ['vehicle-dot', 'vehicle-diamond', 'vehicle-wedge', 'vehicle-sign', 'vehicle-selected', 'vehicle-picture', 'vehicle-picture-sign', 'vehicle-picture-selected', 'vehicle-picture-selected-sign'];
/** From this zoom on, a picture of the vehicle stands above its sign. */
export const PICTURE_ZOOM = 13;
/** The selected vehicle has its picture as soon as there are signs. */
const SELECTED_PICTURE_ZOOM = 12;
export const STOP_LAYERS = ['stop-dot', 'stop-closed'];
export const DETOUR_LAYERS = ['detour-sign', 'detour-path', 'detour-skipped'];

/** Properties of a vehicle feature. Short names: they are serialised often. */
export interface VehicleProperties {
  /** Handle. */
  h: number;
  /** Line number. */
  n: string;
  /** Gap shown after the number: " +6", " ‹2" or "". */
  d: string;
  /** Sign sprite. */
  s: string;
  /** Wedge sprite. */
  w: string;
  /** Picture of the vehicle. */
  i: string;
  /** Sign sprite under the picture: its nose only points down, the arrow shows the other directions. */
  q: string;
  /** Route colour. */
  c: string;
  /** Sign body, text and outline colours. */
  b: string;
  t: string;
  o: string;
  /** Outline width, image pixels. */
  ow: number;
  /** Colour of the gap. */
  dc: string;
  /** Heading in degrees. */
  r: number;
  /** 1 when late. */
  l: 0 | 1;
  /** Opacity. */
  a: number;
  /** Opacity of the sign. */
  k: number;
  /** Sort key: lower wins the collision. */
  p: number;
  /** 1 when selected. */
  x: 0 | 1;
  /** 1 when the position is estimated. */
  e: 0 | 1;
}

type SourceKey = keyof typeof SOURCES;
export type AppLayer = LayerSpecification & { source: string };

const TEXT_FONT = ['Noto Sans Bold'];
const LABEL_FONT = ['Noto Sans Regular'];
/** Points between the middle of the vehicle and the middle of its sign, or its arrow. */
const SIGN_DROP = 29;
const ARROW_ORBIT = 30;

export function buildLayers(palette: Palette, signScale: number): Record<SourceKey, AppLayer[]> {
  const notSelected = ['==', ['get', 'x'], 0];
  const signLayout = {
    'icon-image': ['get', 's'],
    'icon-size': signScale,
    'icon-padding': 0,
    'text-field': ['format', ['get', 'n'], {}, ['get', 'd'], { 'text-color': ['get', 'dc'] }],
    'text-font': TEXT_FONT,
    'text-size': 14 * signScale,
    'text-max-width': 40,
    'text-padding': 0,
    'icon-optional': false,
    'text-optional': false,
    'symbol-sort-key': ['get', 'p'],
  };
  const signPaint = {
    'icon-color': ['get', 'b'],
    'icon-halo-color': ['get', 'o'],
    'icon-halo-width': ['get', 'ow'],
    'icon-opacity': ['get', 'k'],
    'text-color': ['get', 't'],
    'text-opacity': ['get', 'k'],
  };
  /** The sign, lowered under the picture. Text offsets are in ems. */
  const under = (textSize: number) => ({
    'icon-image': ['get', 'q'],
    'icon-offset': [0, SIGN_DROP],
    'text-offset': [0, SIGN_DROP / textSize],
  });
  const always = {
    'icon-allow-overlap': true,
    'text-allow-overlap': true,
    'icon-ignore-placement': true,
    'text-ignore-placement': true,
  };
  const selectedSign = { ...signLayout, 'icon-size': 1.15 * signScale, 'text-size': 16 * signScale, ...always };
  const picture = { 'icon-image': ['get', 'i'], 'icon-allow-overlap': true, 'icon-ignore-placement': true };
  /** Turns around the picture: the offset is applied before the rotation. */
  const arrow = (scale: number) => ({
    'icon-image': ['get', 'w'],
    'icon-rotate': ['get', 'r'],
    'icon-rotation-alignment': 'map',
    'icon-offset': [0, -ARROW_ORBIT],
    'icon-allow-overlap': true,
    'icon-ignore-placement': true,
    'icon-size': scale,
  });
  const arrowPaint = {
    'icon-color': ['get', 'c'],
    'icon-halo-color': palette.signBody,
    'icon-halo-width': 4,
    'icon-opacity': ['get', 'a'],
  };
  const hasHeading = ['!', ['in', 'dot', ['get', 'w']]];
  const isSelected = ['==', ['get', 'x'], 1];
  const isEstimated = ['==', ['get', 'e'], 1];
  /** A ring for an estimated position, a full dot for a measured one. */
  const dotColors = (estimated: unknown, measured: unknown) => ['case', isEstimated, estimated, measured];
  /** Under the picture, so that it frames it. */
  const ring = (scale: number) => ({ 'icon-image': 'ring-dashed', 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-size': scale });
  const ringPaint = { 'icon-color': ['get', 'c'], 'icon-halo-color': palette.signBody, 'icon-halo-width': 2 };
  const layers = {
    zone: [
      {
        id: 'zone-area',
        type: 'fill',
        filter: ['==', ['get', 'kind'], 'area'],
        paint: { 'fill-color': palette.accent, 'fill-opacity': 0.1 },
      },
      {
        id: 'zone-edge',
        type: 'line',
        filter: ['==', ['get', 'kind'], 'area'],
        paint: { 'line-color': palette.accent, 'line-width': 2.5 },
      },
      {
        id: 'zone-center',
        type: 'circle',
        filter: ['==', ['get', 'kind'], 'center'],
        paint: { 'circle-radius': 4, 'circle-color': palette.accent, 'circle-stroke-width': 2, 'circle-stroke-color': palette.raised },
      },
      {
        id: 'zone-handle',
        type: 'circle',
        filter: ['==', ['get', 'kind'], 'handle'],
        paint: { 'circle-radius': 11, 'circle-color': palette.raised, 'circle-stroke-width': 3, 'circle-stroke-color': palette.accent },
      },
    ],
    traffic: buildTrafficLayers(palette),
    lines: [
      {
        id: 'line-casing',
        type: 'line',
        filter: ['==', ['get', 'kind'], 'route'],
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': palette.signBody, 'line-width': 7, 'line-opacity': ['get', 'opacity'] },
      },
      {
        id: 'line-core',
        type: 'line',
        filter: ['==', ['get', 'kind'], 'route'],
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': ['get', 'color'], 'line-width': 3, 'line-opacity': ['get', 'opacity'] },
      },
      {
        id: 'line-walk',
        type: 'line',
        filter: ['==', ['get', 'kind'], 'walk'],
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': palette.accent, 'line-width': 4, 'line-dasharray': [0.1, 2] },
      },
      ...detourLayers(palette, signScale),
    ],
    stops: [
      {
        id: 'stop-dot',
        type: 'circle',
        filter: ['!', ['in', ['get', 'state'], ['literal', ['closed', 'doubtful']]]],
        paint: {
          'circle-radius': ['match', ['get', 'state'], 'selected', 7, 'end', 6, 4],
          'circle-color': ['match', ['get', 'state'], 'selected', palette.accent, palette.raised],
          'circle-stroke-width': ['match', ['get', 'state'], 'selected', 3, 'followed', 3, 2],
          'circle-stroke-color': [
            'match',
            ['get', 'state'],
            'selected',
            palette.raised,
            'followed',
            palette.accent,
            'end',
            palette.accent,
            palette.inkSecondary,
          ],
        },
      },
      {
        id: 'stop-closed',
        type: 'symbol',
        filter: ['in', ['get', 'state'], ['literal', ['closed', 'doubtful']]],
        layout: { 'icon-image': 'cross', 'icon-allow-overlap': true },
        paint: { 'icon-color': ['match', ['get', 'state'], 'doubtful', palette.detour, palette.danger], 'icon-halo-color': palette.raised, 'icon-halo-width': 3 },
      },
      {
        id: 'stop-name',
        type: 'symbol',
        minzoom: 15,
        layout: {
          'text-field': ['get', 'name'],
          'text-font': LABEL_FONT,
          'text-size': 13,
          'text-anchor': 'top',
          'text-offset': [0, 0.8],
          'text-max-width': 9,
          'text-optional': true,
        },
        paint: { 'text-color': palette.ink, 'text-halo-color': palette.mapLand, 'text-halo-width': 1.5 },
      },
    ],
    user: [
      {
        id: 'user-halo',
        type: 'circle',
        paint: { 'circle-radius': 22, 'circle-color': palette.accent, 'circle-opacity': 0.16 },
      },
      {
        id: 'user-dot',
        type: 'circle',
        paint: {
          'circle-radius': 7,
          'circle-color': palette.accent,
          'circle-stroke-width': 3,
          'circle-stroke-color': '#FFFFFF',
        },
      },
    ],
    vehicles: [
      {
        id: 'vehicle-dot',
        type: 'circle',
        maxzoom: 9.8,
        filter: ['all', ['==', ['get', 'l'], 0], notSelected],
        paint: {
          // The whole country holds thousands of them: smaller when far.
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 1.3, 8, 1.8, 9.8, 2.4],
          'circle-color': dotColors(palette.signBody, ['get', 'c']),
          'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 6, 1, 9.8, 1.8],
          'circle-stroke-color': dotColors(['get', 'c'], palette.signBody),
          'circle-opacity': ['get', 'a'],
          'circle-stroke-opacity': ['get', 'a'],
        },
      },
      {
        id: 'vehicle-diamond',
        type: 'symbol',
        maxzoom: 9.8,
        filter: ['all', ['==', ['get', 'l'], 1], notSelected],
        layout: {
          'icon-image': ['case', isEstimated, 'diamond-open', 'diamond'],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
          'icon-size': ['interpolate', ['linear'], ['zoom'], 6, 0.5, 9.8, 0.85],
        },
        paint: {
          'icon-color': ['get', 'c'],
          'icon-halo-color': palette.signBody,
          'icon-halo-width': ['interpolate', ['linear'], ['zoom'], 6, 1.2, 9.8, 4],
          'icon-opacity': ['get', 'a'],
        },
      },
      {
        id: 'vehicle-wedge',
        type: 'symbol',
        minzoom: 9.8,
        maxzoom: PICTURE_ZOOM,
        filter: notSelected,
        layout: {
          'icon-image': ['get', 'w'],
          'icon-rotate': ['get', 'r'],
          'icon-rotation-alignment': 'map',
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
          'icon-size': signScale,
        },
        paint: {
          'icon-color': ['get', 'c'],
          'icon-halo-color': palette.signBody,
          'icon-halo-width': 4,
          'icon-opacity': ['get', 'a'],
        },
      },
      { id: 'vehicle-sign', type: 'symbol', minzoom: 12, maxzoom: PICTURE_ZOOM, filter: notSelected, layout: signLayout, paint: signPaint },
      {
        id: 'vehicle-picture-arrow',
        type: 'symbol',
        minzoom: PICTURE_ZOOM,
        filter: ['all', notSelected, hasHeading],
        layout: arrow(signScale),
        paint: arrowPaint,
      },
      {
        id: 'vehicle-picture-ring',
        type: 'symbol',
        minzoom: PICTURE_ZOOM,
        filter: ['all', notSelected, isEstimated],
        layout: ring(signScale),
        paint: ringPaint,
      },
      {
        id: 'vehicle-picture',
        type: 'symbol',
        minzoom: PICTURE_ZOOM,
        filter: notSelected,
        layout: { ...picture, 'icon-size': signScale },
        paint: { 'icon-opacity': ['get', 'a'] },
      },
      {
        id: 'vehicle-picture-sign',
        type: 'symbol',
        minzoom: PICTURE_ZOOM,
        filter: notSelected,
        layout: { ...signLayout, ...under(14) },
        paint: signPaint,
      },
      {
        id: 'vehicle-selected-halo',
        type: 'circle',
        filter: ['==', ['get', 'x'], 1],
        paint: {
          'circle-radius': 32 * signScale,
          'circle-color': palette.accent,
          'circle-opacity': 0.22,
          'circle-stroke-width': 3,
          'circle-stroke-color': palette.accent,
        },
      },
      {
        id: 'vehicle-selected',
        type: 'symbol',
        maxzoom: SELECTED_PICTURE_ZOOM,
        filter: isSelected,
        layout: selectedSign,
        paint: signPaint,
      },
      {
        id: 'vehicle-picture-selected-arrow',
        type: 'symbol',
        minzoom: SELECTED_PICTURE_ZOOM,
        filter: ['all', isSelected, hasHeading],
        layout: arrow(1.15 * signScale),
        paint: arrowPaint,
      },
      {
        id: 'vehicle-picture-selected-ring',
        type: 'symbol',
        minzoom: SELECTED_PICTURE_ZOOM,
        filter: ['all', isSelected, isEstimated],
        layout: ring(1.15 * signScale),
        paint: ringPaint,
      },
      {
        id: 'vehicle-picture-selected',
        type: 'symbol',
        minzoom: SELECTED_PICTURE_ZOOM,
        filter: isSelected,
        layout: { ...picture, 'icon-size': 1.15 * signScale },
        paint: { 'icon-opacity': ['get', 'a'] },
      },
      {
        id: 'vehicle-picture-selected-sign',
        type: 'symbol',
        minzoom: SELECTED_PICTURE_ZOOM,
        filter: isSelected,
        layout: { ...selectedSign, ...under(16 / 1.15) },
        paint: signPaint,
      },
    ],
  };
  // The literals above are checked by the map engine; the spec types cannot express mixed expressions.
  const withSource = Object.entries(layers).map(([key, list]) => [
    key,
    list.map((layer) => ({ ...layer, source: SOURCES[key as SourceKey] })),
  ]);
  return Object.fromEntries(withSource) as Record<SourceKey, AppLayer[]>;
}

export const gapColors = { late: onSign.late, early: onSign.early, none: onSign.plain };
