import { api } from '@/api';
import type { Route, RouteList } from '@/models/route';
import { cachedList } from '@/features/cachedList';
import { migrateStoredIds } from '@/features/idMigration';
import { createStore, useStore } from '@/lib/store';
import { normalizeText } from '@/lib/network';
import { compareNumbers, compareTexts } from '@/i18n/formats';
import { placeName } from '@/i18n/names';

export interface NetworkState {
  version: string | null;
  items: Route[];
  byId: Map<string, Route>;
  /** Stable until the list changes. The index is valid for that version only. */
  at: (index: number) => Route | undefined;
  /** How many routes of one carrier have each number, see `numberKey`. */
  numbers: Map<string, number>;
}

export const network = createStore<NetworkState>({ version: null, items: [], byId: new Map(), at: () => undefined, numbers: new Map() });

const numberKey = ({ carrierId, shortName }: Pick<Route, 'carrierId' | 'shortName'>) => `${carrierId ?? ''}/${shortName}`;

function accept(list: RouteList) {
  const byIndex: Route[] = [];
  const byId = new Map<string, Route>();
  const numbers = new Map<string, number>();
  for (const route of list.items) {
    byIndex[route.index] = route;
    byId.set(route.id, route);
    numbers.set(numberKey(route), (numbers.get(numberKey(route)) ?? 0) + 1);
  }
  void migrateStoredIds(list.items);
  network.set({ version: list.version, items: list.items, byId, at: (index) => byIndex[index], numbers });
}

export const loadRoutes = cachedList('trajeo.routes', (etag) => api.routes(etag), accept);

export const useRoute = (routeId: string | null | undefined) =>
  useStore(network, (state) => (routeId ? state.byId.get(routeId) : undefined));

/** Lines of the same carrier with this number. Another carrier is told by its name. */
export const useSharedNumber = (route: Pick<Route, 'carrierId' | 'shortName'> | undefined) =>
  useStore(network, (state) => (route ? (state.numbers.get(numberKey(route)) ?? 1) : 1));

/** Local, accent-insensitive search. Works offline. */
export function searchRoutes(items: Route[], text: string, followed: Set<string>, limit = 20): Route[] {
  const needle = normalizeText(text);
  if (!needle) return [];
  const words = needle.split(' ');
  const scored: { route: Route; score: number }[] = [];
  for (const route of items) {
    const number = normalizeText(route.shortName);
    // Whatever the language of the app, both names are known here.
    const name = normalizeText(`${route.longName} ${placeName(route.longName)}`);
    let score = number === needle ? 0 : number.startsWith(needle) ? 1 : -1;
    if (score < 0 && words.every((word) => number === word || name.includes(word))) score = 2;
    if (score < 0) continue;
    scored.push({ route, score: followed.has(route.id) ? score - 10 : score });
  }
  scored.sort(
    (a, b) =>
      a.score - b.score ||
      compareNumbers(a.route.shortName, b.route.shortName) ||
      compareTexts(a.route.longName, b.route.longName),
  );
  return scored.slice(0, limit).map(({ route }) => route);
}
