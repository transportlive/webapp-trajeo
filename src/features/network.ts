import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { requestAs } from '@/api/client';
import type { Route, RouteList } from '@/api/types';
import { createStore, useStore } from '@/lib/store';
import { normalizeText } from '@/lib/network';

const KEY = 'navibee.routes';

export interface NetworkState {
  version: string | null;
  items: Route[];
  byId: Map<string, Route>;
  /** Stable until the list changes. The index is valid for that version only. */
  at: (index: number) => Route | undefined;
  /** How many routes carry each number. */
  numbers: Map<string, number>;
}

export const network = createStore<NetworkState>({ version: null, items: [], byId: new Map(), at: () => undefined, numbers: new Map() });

let etag: string | null = null;

function accept(list: RouteList) {
  const byIndex: Route[] = [];
  const byId = new Map<string, Route>();
  const numbers = new Map<string, number>();
  for (const route of list.items) {
    byIndex[route.index] = route;
    byId.set(route.id, route);
    numbers.set(route.shortName, (numbers.get(route.shortName) ?? 0) + 1);
  }
  network.set({ version: list.version, items: list.items, byId, at: (index) => byIndex[index], numbers });
}

let loading: Promise<void> | null = null;

/** Cached list first, then the server copy when it changed. */
export function loadRoutes(): Promise<void> {
  loading ??= (async () => {
    if (!network.get().version) {
      const stored = await AsyncStorage.getItem(KEY).catch(() => null);
      if (stored) {
        const cached = JSON.parse(stored) as { etag: string | null; list: RouteList };
        etag = cached.etag;
        accept(cached.list);
      }
    }
    const known = etag;
    // Browsers revalidate by themselves; a manual header would only add a CORS preflight.
    const headers = etag && Platform.OS !== 'web' ? { 'If-None-Match': etag } : undefined;
    const answer = await requestAs('/v1/routes', (response) => response.json() as Promise<RouteList>, { headers });
    const list = answer.body;
    if (!list) return;
    etag = answer.headers.get('ETag');
    // The tag also changes when the server adds a field, which the version does not tell.
    if (list.version === network.get().version && etag !== null && etag === known) return;
    accept(list);
    await AsyncStorage.setItem(KEY, JSON.stringify({ etag, list })).catch(() => {});
  })().finally(() => {
    loading = null;
  });
  return loading;
}

export const useRoute = (routeId: string | null | undefined) =>
  useStore(network, (state) => (routeId ? state.byId.get(routeId) : undefined));

export const useIsSharedNumber = (shortName: string) => useStore(network, (state) => (state.numbers.get(shortName) ?? 0) > 1);

/** Local, accent-insensitive search. Works offline. */
export function searchRoutes(items: Route[], text: string, followed: Set<string>, limit = 20): Route[] {
  const needle = normalizeText(text);
  if (!needle) return [];
  const words = needle.split(' ');
  const scored: { route: Route; score: number }[] = [];
  for (const route of items) {
    const number = normalizeText(route.shortName);
    const name = normalizeText(route.longName);
    let score = number === needle ? 0 : number.startsWith(needle) ? 1 : -1;
    if (score < 0 && words.every((word) => number === word || name.includes(word))) score = 2;
    if (score < 0) continue;
    scored.push({ route, score: followed.has(route.id) ? score - 10 : score });
  }
  scored.sort(
    (a, b) =>
      a.score - b.score ||
      a.route.shortName.localeCompare(b.route.shortName, 'fr', { numeric: true }) ||
      a.route.longName.localeCompare(b.route.longName, 'fr'),
  );
  return scored.slice(0, limit).map(({ route }) => route);
}
