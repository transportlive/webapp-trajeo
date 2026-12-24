import type { Palette } from '@/theme/tokens';
import { MAX_SIGN_CHARS, signSpriteName } from './sprites';

/** The sign only stands where a detour is long enough to be seen. */
const SIGN_ZOOM = 11;

/** Dashes and a named sign, crosses on the part left out: no meaning by colour alone. */
export const detourLayers = (palette: Palette, signScale: number) => [
  {
    id: 'detour-skipped-casing',
    type: 'line',
    filter: ['==', ['get', 'kind'], 'detour-skipped'],
    layout: { 'line-join': 'round', 'line-cap': 'butt' },
    paint: { 'line-color': palette.raised, 'line-width': 8 },
  },
  {
    id: 'detour-skipped',
    type: 'line',
    filter: ['==', ['get', 'kind'], 'detour-skipped'],
    layout: { 'line-join': 'round', 'line-cap': 'butt' },
    paint: { 'line-color': palette.lineControl, 'line-width': 3, 'line-opacity': ['get', 'opacity'] },
  },
  {
    id: 'detour-crosses',
    type: 'symbol',
    minzoom: SIGN_ZOOM,
    filter: ['==', ['get', 'kind'], 'detour-skipped'],
    layout: { 'symbol-placement': 'line', 'symbol-spacing': 36, 'icon-image': 'cross', 'icon-size': 0.6, 'icon-allow-overlap': true, 'icon-ignore-placement': true },
    paint: { 'icon-color': palette.inkSecondary, 'icon-halo-color': palette.raised, 'icon-halo-width': 3 },
  },
  {
    id: 'detour-path-casing',
    type: 'line',
    filter: ['==', ['get', 'kind'], 'detour-path'],
    layout: { 'line-join': 'round', 'line-cap': 'round' },
    paint: { 'line-color': palette.raised, 'line-width': 9 },
  },
  {
    id: 'detour-path',
    type: 'line',
    filter: ['==', ['get', 'kind'], 'detour-path'],
    layout: { 'line-join': 'round', 'line-cap': 'butt' },
    paint: { 'line-color': palette.detour, 'line-width': 5, 'line-dasharray': [2, 1], 'line-opacity': ['get', 'opacity'] },
  },
  {
    id: 'detour-sign',
    type: 'symbol',
    minzoom: SIGN_ZOOM,
    filter: ['==', ['get', 'kind'], 'detour-sign'],
    layout: {
      'icon-image': signSpriteName(MAX_SIGN_CHARS, null),
      'icon-size': signScale,
      'icon-padding': 0,
      'text-field': ['get', 'name'],
      'text-font': ['Noto Sans Bold'],
      'text-size': 13 * signScale,
      'text-max-width': 40,
      'text-padding': 0,
    },
    paint: { 'icon-color': palette.detour, 'icon-halo-color': palette.raised, 'icon-halo-width': 3, 'text-color': palette.detourOn },
  },
];
