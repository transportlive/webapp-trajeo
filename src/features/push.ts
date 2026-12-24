import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { Platform } from 'react-native';
import { api } from '@/api';
import { isFull } from '@/api/client';
import { strings } from '@/i18n';
import { createPersistedStore } from '@/lib/store';

export type PushResult = 'granted' | 'denied' | 'full' | 'failed' | 'unsupported';

export const push = createPersistedStore('navibee.push', { token: null as string | null });
export const pushSupported = true;

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

/** Asked after the user chose what to be told about, never at launch. */
export async function enablePush(): Promise<PushResult> {
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('service', {
        name: strings.rule.channel,
        importance: Notifications.AndroidImportance.DEFAULT,
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
      });
    }
    const { granted } = await Notifications.requestPermissionsAsync();
    if (!granted) return 'denied';
    const { data } = await Notifications.getDevicePushTokenAsync();
    const token = String(data);
    await api.addDevice(token, Platform.OS);
    push.set({ token });
    return 'granted';
  } catch (error) {
    return isFull(error) ? 'full' : 'failed';
  }
}

export async function disablePush() {
  const { token } = push.get();
  push.set({ token: null });
  if (token) await api.removeDevice(token, Platform.OS).catch(() => {});
}

/**
 * The system may replace the token at any time, and the server drops the old one at the first alert
 * it cannot deliver. Call it once signed in; the returned function stops it.
 */
export function keepPushToken(): () => void {
  const renew = async (data: unknown) => {
    await push.ready;
    const { token } = push.get();
    const next = String(data);
    // Without a token, the user never asked for notifications or turned them off.
    if (!token || next === token) return;
    await api.addDevice(next, Platform.OS);
    push.set({ token: next });
  };
  // A failure keeps the old token here: the next launch tries again.
  const quietly = (task: Promise<void>) => void task.catch(() => {});
  const subscription = Notifications.addPushTokenListener(({ data }) => quietly(renew(data)));
  quietly(push.ready.then(async () => {
    if (push.get().token) await renew((await Notifications.getDevicePushTokenAsync()).data);
  }));
  return () => subscription.remove();
}

/** Opens the line or the stop named by a tapped notification. */
export function listenToNotifications(): () => void {
  const open = (response: Notifications.NotificationResponse | null) => {
    const data = response?.notification.request.content.data as { routeId?: unknown; stopId?: unknown } | undefined;
    if (typeof data?.routeId === 'string') router.navigate({ pathname: '/line/[routeId]', params: { routeId: data.routeId } });
    else if (typeof data?.stopId === 'string') router.navigate({ pathname: '/stop/[stopId]', params: { stopId: data.stopId } });
  };
  open(Notifications.getLastNotificationResponse());
  const subscription = Notifications.addNotificationResponseReceivedListener(open);
  return () => subscription.remove();
}
