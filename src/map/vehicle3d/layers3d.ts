import type { LayerSpecification } from '@maplibre/maplibre-gl-style-spec';
import type { Palette, Scheme } from '@/theme/tokens';
import { brand, onSign } from '@/theme/tokens';
import type { PartName } from './body';
import { FADE_END, FADE_START } from './view';

export const SOURCE_3D = 'app-vehicles-3d';
/** Options of the source on both platforms. At zoom 17 a tile step is 2.4 cm. */
export const SOURCE_3D_OPTIONS = { maxzoom: 17, tolerance: 0, buffer: 8 };
/** Layers that answer a tap, with the handle in `h`. */
export const VEHICLE_3D_LAYERS = ['vehicle-3d', 'vehicle-3d-faded', 'vehicle-3d-sign'];

const SIGN_LIFT = 17;

type PartColors = Record<Exclude<PartName, 'shadow'>, string>;

const colors: Record<Scheme, PartColors> = {
  light: {
    wheel: '#22292C',
    skirt: brand.navy,
    panel: '#F3F5F6',
    glass: '#2C3A44',
    door: '#4A5E6C',
    roof: '#D5DBDD',
    unit: '#9AA6AB',
    joint: '#465257',
    display: brand.honey,
    headlight: '#FFFFFF',
    taillight: '#AD231C',
    late: '#A23600',
    plain: '#A9B3B7',
    plainRoof: '#BFC7CA',
  },
  dark: {
    wheel: '#07090A',
    skirt: '#4A66B4',
    panel: '#D7DEE1',
    glass: '#18222A',
    door: '#5E7585',
    roof: '#AEBABE',
    unit: '#74838A',
    joint: '#465257',
    display: brand.honey,
    headlight: '#FFFFFF',
    taillight: '#FF6B5E',
    late: onSign.late,
    plain: '#808D92',
    plainRoof: '#96A2A7',
  },
};

const fade = (from: number, to: number) => ['interpolate', ['linear'], ['zoom'], FADE_START, from, FADE_END, to];

/**
 * The 2D vehicle layers in 3D mode: they fade out where the bodies fade in and
 * stop there, so that hidden signs do not take the place of the visible ones.
 */
export function fadeFlatLayers<T extends LayerSpecification>(layers: T[]): T[] {
  return layers.map((layer) => {
    const paint: Record<string, unknown> = { ...layer.paint };
    const keys =
      layer.type === 'circle'
        ? ['circle-opacity', 'circle-stroke-opacity']
        : layer.type === 'symbol' && layer.layout && 'text-field' in layer.layout
          ? ['icon-opacity', 'text-opacity']
          : ['icon-opacity'];
    for (const key of keys) paint[key] = ['interpolate', ['linear'], ['zoom'], FADE_START, paint[key] ?? 1, FADE_END, 0];
    return { ...layer, paint, maxzoom: Math.min(layer.maxzoom ?? 24, FADE_END) } as T;
  });
}

/** `signLayer` is the `vehicle-sign` layer of `buildLayers`: the label looks the same in 2D and 3D. */
export function buildLayers3D(palette: Palette, scheme: Scheme, signLayer: LayerSpecification) {
  const color = ['match', ['get', 'k'], ...Object.entries(colors[scheme]).flat(), colors[scheme].plain];
  const body = (id: string, faded: 0 | 1, opacity: number) => ({
    id,
    type: 'fill-extrusion',
    source: SOURCE_3D,
    minzoom: FADE_START,
    filter: ['all', ['has', 'k'], ['!=', ['get', 'k'], 'shadow'], ['==', ['get', 'f'], faded]],
    paint: {
      'fill-extrusion-color': color,
      'fill-extrusion-base': ['get', 'b'],
      'fill-extrusion-height': ['get', 't'],
      'fill-extrusion-opacity': fade(0, opacity),
      'fill-extrusion-vertical-gradient': false,
    },
  });
  const sign = signLayer as unknown as { layout: object; paint: object };
  const shadow = ['==', ['get', 'k'], 'shadow'];
  return {
    /** To insert under the bodies. */
    ground: [
      {
        id: 'vehicle-3d-shadow',
        type: 'fill',
        source: SOURCE_3D,
        minzoom: FADE_START,
        filter: shadow,
        paint: { 'fill-color': '#0B0F10', 'fill-opacity': fade(0, scheme === 'dark' ? 0.45 : 0.2) },
      },
      {
        id: 'vehicle-3d-ring',
        type: 'line',
        source: SOURCE_3D,
        minzoom: FADE_START,
        filter: ['all', shadow, ['==', ['get', 'x'], 1]],
        layout: { 'line-join': 'round' },
        paint: { 'line-color': palette.accent, 'line-width': 4 },
      },
    ] as unknown as LayerSpecification[],
    bodies: [body('vehicle-3d', 0, 1), body('vehicle-3d-faded', 1, 0.45)] as unknown as LayerSpecification[],
    signs: [
      {
        id: 'vehicle-3d-sign',
        type: 'symbol',
        source: SOURCE_3D,
        minzoom: FADE_START,
        filter: ['!', ['has', 'k']],
        layout: { ...sign.layout, 'icon-anchor': 'center', 'symbol-sort-key': ['get', 'p'] },
        // The point is just above the roof: lift the sign by half its height, so that it covers nothing.
        paint: { ...sign.paint, 'icon-translate': [0, -SIGN_LIFT], 'text-translate': [0, -SIGN_LIFT] },
      },
    ] as unknown as LayerSpecification[],
  };
}

/**
 * Buildings of the base map, drawn after the vehicles and see-through: a bus
 * behind a house stays visible. Heights come from `render_height`.
 */
export const buildingsLayer = (scheme: Scheme) =>
  ({
    id: 'app-buildings-3d',
    type: 'fill-extrusion',
    source: 'openmaptiles',
    'source-layer': 'building',
    minzoom: 15,
    filter: ['!=', ['get', 'hide_3d'], true],
    paint: {
      'fill-extrusion-color': scheme === 'dark' ? '#2A3337' : '#D5DBDC',
      'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 15, 0, 16, ['coalesce', ['get', 'render_height'], 0]],
      'fill-extrusion-base': ['interpolate', ['linear'], ['zoom'], 15, 0, 16, ['coalesce', ['get', 'render_min_height'], 0]],
      // From close the roofs would cover the whole screen: they leave the street and the vehicles to be seen.
      'fill-extrusion-opacity': ['interpolate', ['linear'], ['zoom'], 16.5, 0.5, 18, 0.12],
    },
  }) as unknown as LayerSpecification;

/** Soft light fixed to the map: a vehicle keeps its lit side when the view turns. */
export const light3D = (scheme: Scheme) => ({
  anchor: 'map' as const,
  color: '#FFFFFF',
  intensity: scheme === 'dark' ? 0.3 : 0.35,
  position: [1.4, 200, 35] as [number, number, number],
});

/**
 * Puts the 3D layers into the base style: street names stay under the
 * vehicles, buildings come over the vehicles, place names over everything.
 */
export function insertLayers3D(
  base: LayerSpecification[],
  three: ReturnType<typeof buildLayers3D>,
  scheme: Scheme,
): LayerSpecification[] {
  const isPlaceName = (layer: LayerSpecification) =>
    layer.type === 'symbol' && !String(layer.layout?.['symbol-placement'] ?? 'point').startsWith('line');
  const hasBuildings = base.some((layer) => 'source' in layer && layer.source === 'openmaptiles');
  return [
    ...base.filter((layer) => !isPlaceName(layer)),
    ...three.ground,
    ...three.bodies,
    ...(hasBuildings ? [buildingsLayer(scheme)] : []),
    ...base.filter(isPlaceName),
  ];
}
