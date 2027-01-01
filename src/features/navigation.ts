import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { Linking, Platform } from 'react-native';
import { API_BASE_URL } from '@/config';
import { createStore } from '@/lib/store';

let mapOnTop = false;
/** Told by the map layout. */
export const setMapOnTop = (value: boolean) => {
  mapOnTop = value;
};

let askedByTab: string | null = null;
let askingTab = '';
/** This page of the map was asked for by another tab: closing it returns there. */
export function markAskedByTab(href: Href, tab: string) {
  askingTab = tab;
  const { pathname, params = {} } = typeof href === 'string' ? { pathname: href } : href;
  askedByTab = pathname.replace(/\[(\w+)\]/g, (_, name: string) => String((params as Record<string, unknown>)[name]));
}
export const isAskedByTab = (pathname: string) => askedByTab === pathname || askedByTab === decodeURIComponent(pathname);
/** Gives the tab that asked. */
export const forgetAskedByTab = (): string => {
  askedByTab = null;
  return askingTab;
};

/** The page to open under the tabs, once the full pages above them are gone: `WantedPage` closes these, then opens it. */
export const wantedPage = createStore({ href: null as Href | null });

/**
 * Opens a page of the tabs, without stacking a second map over the only one.
 * `dismissTo` cannot do it: it opens nothing from another tab, and from a full page it takes
 * the place of an earlier page in the history of the browser, whose way back then leaves the app.
 */
export function openInTabs(href: Href) {
  wantedPage.set({ href });
}

/** Opens a sheet page of the map. */
export function openOnMap(href: Href) {
  if (mapOnTop) router.push(href);
  else openInTabs(href);
}

export const openVehicle = (handle: number) => openOnMap({ pathname: '/vehicle/[handle]', params: { handle: String(handle) } });
export const openLine = (routeId: string) => openOnMap({ pathname: '/line/[routeId]', params: { routeId } });
export const openStop = (stopId: string) => openOnMap({ pathname: '/stop/[stopId]', params: { stopId } });

export function goBack(fallback: Href = '/') {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}

/** Opens a site or another app, never an embedded web view. */
export async function openOutside(url: string): Promise<boolean> {
  // Downloads come from our own server, which is plain HTTP during development.
  if (!/^(https:\/\/|mailto:|tel:)/i.test(url) && !url.startsWith(`${API_BASE_URL}/`)) return false;
  if (Platform.OS === 'web') {
    window.open(url, '_blank', 'noopener,noreferrer');
    return true;
  }
  return Linking.openURL(url).then(
    () => true,
    () => false,
  );
}
