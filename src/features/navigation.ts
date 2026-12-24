import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { Linking, Platform } from 'react-native';
import { API_BASE_URL } from '@/config';

let mapOnTop = false;
/** Told by the map layout. */
export const setMapOnTop = (value: boolean) => {
  mapOnTop = value;
};

/** Opens a sheet page. From a full page, goes back to the only map instead of stacking a second one. */
export function openOnMap(href: Href) {
  if (mapOnTop) router.push(href);
  else router.dismissTo(href);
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
