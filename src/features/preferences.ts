import type { LevelKey } from '@/api/types';
import { createPersistedStore } from '@/lib/store';
import type { LatLon } from '@/lib/geo';
import { ZONE_LETTERS } from '@/lib/network';

export interface RecentSearch {
  kind: 'route' | 'stop';
  id: string;
  name: string;
}

/** Strictly functional choices, kept on the device and never sent. */
export const preferences = createPersistedStore('navibee.preferences', {
  zoomButtons: false,
  gamification: true,
  showStops: true,
  lateOnly: false,
  followedOnly: false,
  lastView: null as { center: LatLon; zoom: number } | null,
  recent: [] as RecentSearch[],
  maxWalkMeters: 1000,
  /** The greeting of the first launch was seen. */
  welcomed: false,
  /** Last level shown to the user, to notice a new one. */
  seenLevel: null as LevelKey | null,
});

export function rememberSearch(item: RecentSearch) {
  preferences.set(({ recent }) => ({
    recent: [item, ...recent.filter((other) => other.kind !== item.kind || other.id !== item.id)].slice(0, 8),
  }));
}

const LEVELS: LevelKey[] = ['passenger', 'regular', 'landmark', 'connector', 'lookout'];

/** True only for a level above one already shown: nothing to celebrate on a first visit. */
export const isLevelUp = (seen: LevelKey | null, level: LevelKey) => seen !== null && LEVELS.indexOf(level) > LEVELS.indexOf(seen);

/** Learning progress lives on the device only: it could reveal habits. */
export const learning = createPersistedStore('navibee.learning', {
  readPages: [] as string[],
  discovered: [] as string[],
  taken: [] as string[],
});

const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id]);

export const markPageRead = (slug: string) =>
  learning.set(({ readPages }) => (readPages.includes(slug) ? {} : { readPages: [...readPages, slug] }));
export const toggleDiscovered = (routeId: string) => learning.set(({ discovered }) => ({ discovered: toggle(discovered, routeId) }));
export const toggleTaken = (routeId: string) => learning.set(({ taken }) => ({ taken: toggle(taken, routeId) }));

/** Badges that only depend on what is stored on the device. */
export function localBadges(state: { readPages: string[]; discovered: string[] }): string[] {
  const zones = new Set(state.discovered.map((id) => id.charAt(0)));
  return [
    state.readPages.includes('lire-une-girouette') && 'sign_reader',
    state.readPages.includes('d-ou-viennent-les-donnees') && 'open_hand',
    ZONE_LETTERS.every((letter) => zones.has(letter)) && 'six_areas',
    state.discovered.length >= 10 && 'terminus',
  ].filter((badge): badge is string => Boolean(badge));
}
