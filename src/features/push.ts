import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { api } from '@/api';
import { isFull, isTemporary } from '@/api/client';
import { keepTrying } from '@/api/keepTrying';
import { session } from '@/api/session';
import { openNotification } from '@/features/openNotification';
import { strings } from '@/i18n';
import { createPersistedStore, useStore } from '@/lib/store';
import type { PushStatus } from './pushStatus';

export type PushResult = 'granted' | 'denied' | 'full' | 'failed' | 'unsupported';

interface PushState {
  /** Known to the server for the current session. */
  token: string | null;
  /** The account that asked for notifications on this device, kept after a sign-out. */
  account: string | null;
  /** The system must still be told to stop receiving for the account that left. */
  leaving: boolean;
}
export const push = createPersistedStore<PushState>('trajeo.push', { token: null, account: null, leaving: false });

/** A refusal is known once the system was asked. */
export const usePushStatus = (): PushStatus => useStore(push, (state) => (state.token ? 'on' : 'off'));

Notifications.setNotificationHandler({
  handleNotification: async () => {
    await push.ready;
    // One that was on its way when the account left is not shown.
    const wanted = push.get().token !== null;
    return { shouldShowBanner: wanted, shouldShowList: wanted, shouldPlaySound: false, shouldSetBadge: false };
  },
});

const accountId = () => session.get().user?.id ?? null;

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
    await finishLeaving();
    const { data } = await Notifications.getDevicePushTokenAsync();
    const token = String(data);
    await api.addDevice(token, Platform.OS);
    push.set({ token, account: accountId() });
    return 'granted';
  } catch (error) {
    return isFull(error) ? 'full' : 'failed';
  }
}

/** The server knows this phone no more: the account is gone. */
export const forgetPush = () => push.set({ token: null });

/** False when this phone may still receive something. */
export async function disablePush(): Promise<boolean> {
  try {
    const { token } = push.get();
    if (token) await api.removeDevice(token);
    push.set({ token: null, account: null });
    return true;
  } catch {
    return false;
  }
}

let unregistering: Promise<void> | null = null;

/** Works without a network on iOS. Android needs one, so a failure is tried again. */
export function finishLeaving(): Promise<void> {
  unregistering ??= push.ready
    .then(async () => {
      if (!push.get().leaving) return;
      await Notifications.unregisterForNotificationsAsync();
      push.set({ leaving: false });
    })
    .finally(() => {
      unregistering = null;
    });
  return unregistering;
}

/** At a sign-out. The server forgets this phone with its session; here nothing more is shown, even without a network. */
export async function leavePush() {
  await push.ready;
  if (!push.get().account) return;
  push.set({ token: null, leaving: true });
  await Notifications.dismissAllNotificationsAsync().catch(() => {});
  keepTrying(finishLeaving);
}

/** Tells the server about this phone, when its account asked for notifications here and the token is new. */
async function register(data?: unknown) {
  await push.ready;
  const account = accountId();
  if (!account || push.get().account !== account) return;
  await finishLeaving();
  const token = String(data ?? (await Notifications.getDevicePushTokenAsync()).data);
  if (token === push.get().token) return;
  try {
    await api.addDevice(token, Platform.OS);
  } catch (error) {
    if (isTemporary(error)) throw error;
    // Refused, for example too many phones: the next launch asks again.
    return;
  }
  if (accountId() === account) push.set({ token });
}

/** A new session, after a sign-in or a password change: the server removed this phone with the old one. */
export async function registerAgain() {
  await push.ready;
  push.set({ token: null });
  keepTrying(() => register());
}

/**
 * The system may replace the token at any time, and the server drops the old one at the first alert
 * it cannot deliver. Call it once signed in; the returned function stops it.
 */
export function keepPushToken(): () => void {
  let stop = keepTrying(() => register());
  const subscription = Notifications.addPushTokenListener(({ data }) => {
    stop();
    stop = keepTrying(() => register(data));
  });
  return () => {
    stop();
    subscription.remove();
  };
}

/** Opens the line or the stop named by a tapped notification. */
export function listenToNotifications(): () => void {
  const open = (response: Notifications.NotificationResponse | null) => {
    if (response) openNotification(response.notification.request.content.data);
  };
  open(Notifications.getLastNotificationResponse());
  const subscription = Notifications.addNotificationResponseReceivedListener(open);
  return () => subscription.remove();
}
