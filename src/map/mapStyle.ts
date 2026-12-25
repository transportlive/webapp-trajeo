import type { LayerSpecification, StyleSpecification } from '@maplibre/maplibre-gl-style-spec';
import { useEffect, useMemo, useState } from 'react';
import { MAP_STYLE_URL } from '@/config';
import { language } from '@/i18n/language';
import type { Palette, Scheme } from '@/theme/tokens';

/** Layers of the OpenMapTiles schema that would compete with the buses. */
const HIDDEN_SOURCE_LAYERS = new Set(['poi', 'aerodrome_label', 'housenumber', 'mountain_peak']);
/** The places of the base map, called as in the language of the app. */
const localName = () => ['coalesce', ['get', `name:${language()}`], ['get', 'name']];

/** Recolours an OpenMapTiles style with the app palette and removes what distracts. */
export function themeMapStyle(style: StyleSpecification, palette: Palette): StyleSpecification {
  const layers: LayerSpecification[] = [];
  for (const layer of style.layers) {
    const sourceLayer = 'source-layer' in layer ? (layer['source-layer'] ?? '') : '';
    if (layer.type === 'raster' || HIDDEN_SOURCE_LAYERS.has(sourceLayer) || /shield|oneway/.test(layer.id)) continue;
    const next = JSON.parse(JSON.stringify(layer)) as LayerSpecification & { paint?: Record<string, unknown> };
    if (next.type === 'background') {
      next.paint = { 'background-color': palette.mapLand };
    } else if (next.type === 'fill') {
      const color =
        sourceLayer === 'water'
          ? palette.mapWater
          : /wood|park|forest|grass/.test(layer.id) || sourceLayer === 'park'
            ? palette.mapForest
            : sourceLayer === 'transportation'
              ? palette.mapRoad
              : palette.mapBuilt;
      next.paint = { 'fill-color': color, 'fill-antialias': true };
    } else if (next.type === 'line') {
      const paint = next.paint ?? {};
      delete paint['line-gradient'];
      paint['line-color'] =
        sourceLayer === 'waterway'
          ? palette.mapWater
          : sourceLayer === 'boundary'
            ? palette.lineControl
            : /casing/.test(layer.id)
              ? palette.lineSubtle
              : /railway/.test(layer.id)
                ? palette.lineSubtle
                : palette.mapRoad;
      next.paint = paint;
    } else if (next.type === 'symbol') {
      const paint = next.paint ?? {};
      paint['text-color'] = palette.inkSecondary;
      paint['text-halo-color'] = palette.mapLand;
      paint['text-halo-width'] = 1.5;
      delete paint['text-halo-blur'];
      next.paint = paint;
      const layout = (next.layout ?? {}) as Record<string, unknown>;
      if ('text-field' in layout) layout['text-field'] = localName();
      delete layout['text-transform'];
      delete layout['icon-image'];
      next.layout = layout as typeof next.layout;
    }
    layers.push(next as LayerSpecification);
  }
  // The icons of the base map are all hidden: their images would only delay the first vehicles.
  const { sprite: _sprite, ...rest } = style;
  return { ...rest, layers };
}

/** Before the base map has arrived, or without it, the buses, lines and stops still show on a plain ground. */
export const plainStyle = (palette: Palette): StyleSpecification => ({
  version: 8,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: {},
  layers: [{ id: 'background', type: 'background', paint: { 'background-color': palette.mapLand } }],
});

const downloaded = new Map<string, Promise<StyleSpecification>>();

function fetchStyle(url: string): Promise<StyleSpecification> {
  let pending = downloaded.get(url);
  if (!pending) {
    pending = fetch(url).then((response) => {
      if (!response.ok) throw new Error(`map style: HTTP ${response.status}`);
      return response.json() as Promise<StyleSpecification>;
    });
    pending.catch(() => downloaded.delete(url));
    downloaded.set(url, pending);
  }
  return pending;
}

/** Never makes the vehicles wait: the plain ground is there until the base map arrives. */
export function useMapStyle(scheme: Scheme, palette: Palette): { style: StyleSpecification; failed: boolean } {
  const url = MAP_STYLE_URL[scheme];
  const [state, setState] = useState<{ url: string; style: StyleSpecification | null }>({ url: '', style: null });
  useEffect(() => {
    let current = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = (attempt: number) => {
      fetchStyle(url).then(
        (style) => current && setState({ url, style }),
        () => {
          if (!current) return;
          setState({ url, style: null });
          timer = setTimeout(() => load(attempt + 1), Math.min(60_000, 5_000 * 2 ** attempt));
        },
      );
    };
    load(0);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [url]);

  const ready = state.url === url;
  const style = useMemo(
    () => (ready && state.style ? themeMapStyle(state.style, palette) : plainStyle(palette)),
    [ready, state.style, palette],
  );
  return { style, failed: ready && !state.style };
}
