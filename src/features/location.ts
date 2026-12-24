import * as Location from 'expo-location';
import type { LatLon } from '@/lib/geo';
import { createStore } from '@/lib/store';

export type LocationStatus = 'unknown' | 'granted' | 'denied' | 'unavailable';

/** Position of the user. Stays on the device unless a screen says otherwise. */
export const userLocation = createStore<{ status: LocationStatus; position: LatLon | null; busy: boolean }>({
  status: 'unknown',
  position: null,
  busy: false,
});

const toLatLon = ({ coords }: Location.LocationObject): LatLon => ({ lat: coords.latitude, lon: coords.longitude });

/** Only ever called after a tap that needs the position. */
export async function locate(): Promise<LatLon | null> {
  userLocation.set({ busy: true });
  try {
    const { granted } = await Location.requestForegroundPermissionsAsync();
    if (!granted) {
      userLocation.set({ status: 'denied', position: null });
      return null;
    }
    const position = toLatLon(await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    userLocation.set({ status: 'granted', position });
    return position;
  } catch {
    userLocation.set({ status: 'unavailable' });
    return null;
  } finally {
    userLocation.set({ busy: false });
  }
}

/** Follows the user while the map is on screen. Never in the background. */
export function watchLocation(): () => void {
  let subscription: Location.LocationSubscription | null = null;
  let stopped = false;
  Location.watchPositionAsync({ accuracy: Location.Accuracy.Balanced, distanceInterval: 25, timeInterval: 10_000 }, (update) =>
    userLocation.set({ position: toLatLon(update) }),
  ).then(
    (started) => {
      if (stopped) started.remove();
      else subscription = started;
    },
    () => {},
  );
  return () => {
    stopped = true;
    subscription?.remove();
  };
}
