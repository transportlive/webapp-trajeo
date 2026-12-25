import type { Route } from '@/models/route';
import { mapChoice } from '@/features/map/choice';
import { focusMap } from '@/features/mapScene';
import { goBack, openInTabs } from '@/features/navigation';
import { places, rememberPlace } from '@/features/places';
import { setTripPlace } from '@/features/trip';
import type { TripPlace } from '@/features/trip';
import { startZone, zoneDraft } from '@/features/zone';
import type { LatLon } from '@/lib/geo';
import { createStore } from '@/lib/store';

/** What the search page picks, when it is not simply opening things. */
export type Pick = 'from' | 'to' | 'zone' | 'home' | 'work' | 'route' | 'stop' | 'stopTo' | 'area';
const PICKS: readonly string[] = ['from', 'to', 'zone', 'home', 'work', 'route', 'stop', 'stopTo', 'area'] satisfies Pick[];
export const readPick = (value: string | string[] | undefined): Pick | undefined =>
  typeof value === 'string' && PICKS.includes(value) ? (value as Pick) : undefined;

export const picksPlace = (pick: Pick) => pick !== 'route' && pick !== 'stop' && pick !== 'stopTo';

export interface PickedStop {
  id: string;
  name: string;
}

/** Answers of the search page for forms, read once by the page that asked. */
export const picked = createStore({
  route: null as Route | null,
  stop: null as PickedStop | null,
  stopTo: null as PickedStop | null,
  /** Around which a board looks. */
  area: null as TripPlace | null,
});

export function applyPlace(pick: Pick, place: TripPlace, fromSearch: boolean) {
  if (pick === 'home' || pick === 'work') {
    places.set({ [pick]: place });
    goBack('/places');
    return;
  }
  if (pick === 'area') {
    picked.set({ area: place });
    goBack('/boards');
    return;
  }
  if (fromSearch) rememberPlace(place);
  if (pick === 'zone') {
    startZone(place, zoneDraft.get().radiusMeters, zoneDraft.get().savedId);
    openInTabs('/zone');
    return;
  }
  setTripPlace(pick as 'from' | 'to', place);
  openInTabs('/trip');
}

/** Opens the sheet of a point from another page. One that has a name is also brought to the middle of the map. */
export function showPoint(point: LatLon & { name?: string }) {
  mapChoice.set({ choice: { kind: 'point', point } });
  if (point.name) focusMap({ lat: point.lat, lon: point.lon, zoom: 16 });
  openInTabs('/choice');
}
