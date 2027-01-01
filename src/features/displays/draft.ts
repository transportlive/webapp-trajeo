import { language } from '@/i18n/language';
import type { BoardArea, BoardContent, BoardLanguage, BoardTheme, BoardWidget, DeparturesContent } from '@/models/board';
import type { VehicleKind } from '@/models/vehicle';

/** Everything that the form holds, whatever the type: going from stops to a place and back loses nothing. */
export interface Draft {
  type: BoardContent['type'];
  name: string;
  where: 'stops' | 'area';
  stopIds: string[];
  area: BoardArea | null;
  routeIds: string[];
  carriers: string[];
  kinds: VehicleKind[];
  widgets: BoardWidget[];
  theme: BoardTheme;
  language: BoardLanguage;
}

export const WIDGETS: BoardWidget[] = ['vehicles', 'delays', 'cancelled', 'detours', 'alerts', 'departures', 'punctuality'];
export const MAX_STOPS = 8;
export const MAX_LINES = 60;
/** Nobody walks further from a shop; a depot and its surroundings are larger. */
export const RADII = { departures: [200, 300, 500, 750, 1000], watch: [300, 500, 1000, 2000, 5000] };

export const emptyDraft = (type: Draft['type']): Draft => ({
  type,
  name: '',
  where: 'stops',
  stopIds: [],
  area: null,
  routeIds: [],
  carriers: [],
  kinds: [],
  widgets: ['vehicles', 'delays', 'cancelled', 'alerts'],
  theme: 'auto',
  // That of its owner, who may choose another one.
  language: language(),
});

export function draftOf(name: string, content: BoardContent): Draft {
  const { type, theme, routeIds } = content;
  const base = { ...emptyDraft(type), name, theme, language: content.language ?? 'fr', routeIds };
  if (content.type === 'watch') {
    const { carriers, stopIds, area, widgets } = content;
    return { ...base, carriers, stopIds, area, widgets };
  }
  const { place, kinds } = content;
  if (place.type === 'stops') return { ...base, kinds, stopIds: place.stopIds };
  const { lat, lon, radiusMeters, name: placeName } = place;
  return { ...base, kinds, where: 'area', area: { name: placeName, lat, lon, radiusMeters } };
}

function placeOf({ where, stopIds, area }: Draft): DeparturesContent['place'] | null {
  if (where === 'stops') return stopIds.length ? { type: 'stops', stopIds } : null;
  return area ? { type: 'area', ...area } : null;
}

/** Null while something is missing: there is nothing to show nor to save yet. */
export function contentOf(draft: Draft): BoardContent | null {
  const { type, theme, language, routeIds, kinds, carriers, stopIds, area, widgets } = draft;
  if (type === 'watch') {
    const subject = carriers.length || routeIds.length || stopIds.length || area;
    return subject && widgets.length ? { type, carriers, routeIds, stopIds, area, widgets, theme, language } : null;
  }
  const place = placeOf(draft);
  return place && { type, place, routeIds, kinds, theme, language };
}
