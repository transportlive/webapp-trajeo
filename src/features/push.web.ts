import { useSyncExternalStore } from 'react';
import { api } from '@/api';
import { isFull, isTemporary } from '@/api/client';
import { keepTrying } from '@/api/keepTrying';
import { session } from '@/api/session';
import { serverConfig } from '@/features/config';
import { openNotification } from '@/features/openNotification';
import { createPersistedStore, createStore, useStore } from '@/lib/store';
import type { PushStatus } from './pushStatus';

export type PushResult = 'granted' | 'denied' | 'full' | 'failed' | 'unsupported';

/** Who asked for notifications in this browser: kept, unlike the session. */
export const push = createPersistedStore<{ account: string | null }>('trajeo.push', { account: null });
/** The server knows this browser for the present session, which ends with the page. */
const connected = createStore({ isKnown: false });

const WORKER = '/sw.js';
const accountId = () => session.get().user?.id ?? null;
const isAble = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
/** An iPad presents itself as a Mac with a touch screen. */
const isApplePhone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

function statusNow(isKnown: boolean, account: string | null, user: string | null, key: string | null | undefined): PushStatus {
  if (!isAble()) return isApplePhone() && !isInstalled() ? 'homeScreen' : 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  if (!key) return 'unavailable';
  return isKnown && account === user && Notification.permission === 'granted' ? 'on' : 'off';
}

/** The person may change the permission in another place and come back. */
const onReturn = (listener: () => void) => {
  document.addEventListener('visibilitychange', listener);
  return () => document.removeEventListener('visibilitychange', listener);
};

export function usePushStatus(): PushStatus {
  const isKnown = useStore(connected, (state) => state.isKnown);
  const account = useStore(push, (state) => state.account);
  const user = useStore(session, (state) => state.user?.id ?? null);
  const key = useStore(serverConfig, (state) => state.config?.webPushKey);
  const read = () => statusNow(isKnown, account, user, key);
  return useSyncExternalStore(onReturn, read, read);
}

const bytesOf = (text: string) => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (letter) => letter.charCodeAt(0));

const isSameKey = (held: ArrayBuffer | null | undefined, wanted: Uint8Array) => {
  const known = new Uint8Array(held ?? new ArrayBuffer(0));
  return known.length === wanted.length && known.every((byte, index) => byte === wanted[index]);
};

const existing = async () => (isAble() ? ((await (await navigator.serviceWorker.getRegistration('/'))?.pushManager.getSubscription()) ?? null) : null);

/** The one of this browser, made if needed. */
async function subscription(key: string): Promise<PushSubscription> {
  await navigator.serviceWorker.register(WORKER, { scope: '/', updateViaCache: 'none' });
  const { pushManager } = await navigator.serviceWorker.ready;
  const wanted = bytesOf(key);
  const held = await pushManager.getSubscription();
  if (held && isSameKey(held.options.applicationServerKey, wanted)) return held;
  // Tied to a key that the server does not use any more.
  await held?.unsubscribe();
  return pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: wanted });
}

/** The server knows this browser no more: the account or its session is gone. */
export const forgetPush = () => connected.set({ isKnown: false });

/** Asked after the user chose what to be told about, never at launch. */
export async function enablePush(): Promise<PushResult> {
  const key = serverConfig.get().config?.webPushKey;
  if (!isAble() || !key) return 'unsupported';
  try {
    // First, and at once: a browser only asks right after a click.
    if ((await Notification.requestPermission()) !== 'granted') return 'denied';
    const own = await subscription(key);
    await api.addBrowser(own.toJSON());
    push.set({ account: accountId() });
    connected.set({ isKnown: true });
    return 'granted';
  } catch (error) {
    return isFull(error) ? 'full' : 'failed';
  }
}

/** False when this browser may still receive something. */
export async function disablePush(): Promise<boolean> {
  try {
    const own = await existing();
    // The push service refuses the messages from then on, even if our server is not told.
    if (own && !(await own.unsubscribe())) return false;
    forgetPush();
    push.set({ account: null });
    if (own) await api.removeBrowser(own.toJSON()).catch(() => {});
    return true;
  } catch {
    return false;
  }
}

export const finishLeaving = async () => {};

/** At a sign-out: this browser receives nothing more, even without a network. */
export async function leavePush() {
  await push.ready;
  forgetPush();
  const own = await existing().catch(() => null);
  await own?.unsubscribe().catch(() => false);
  const worker = await navigator.serviceWorker?.getRegistration('/').catch(() => undefined);
  for (const shown of (await worker?.getNotifications?.()) ?? []) shown.close();
}

/** Ties this browser to the present session: the one before ends, and with it its messages. */
async function register() {
  await push.ready;
  const account = accountId();
  if (!account || !isAble()) return;
  if (push.get().account !== account) {
    // Someone else asked for them here: they do not go on under the eyes of another person.
    await (await existing())?.unsubscribe();
    forgetPush();
    push.set({ account: null });
    return;
  }
  if (connected.get().isKnown || Notification.permission !== 'granted') return;
  const { config } = serverConfig.get();
  if (!config) throw new Error('settings of the server not known yet');
  if (!config.webPushKey) return;
  const own = await subscription(config.webPushKey);
  try {
    await api.addBrowser(own.toJSON());
  } catch (error) {
    if (isTemporary(error)) throw error;
    return;
  }
  if (accountId() === account) connected.set({ isKnown: true });
}

/** A new session, after a sign-in or a password change: the server removed this browser with the old one. */
export async function registerAgain() {
  await push.ready;
  forgetPush();
  keepTrying(register);
}

export function keepPushToken(): () => void {
  return keepTrying(register);
}

/** Opens what was tapped, when a page of the app is already there. */
export function listenToNotifications(): () => void {
  if (!('serviceWorker' in navigator)) return () => {};
  const open = ({ data }: MessageEvent) => {
    if (data?.type === 'notification') openNotification(data.data);
  };
  navigator.serviceWorker.addEventListener('message', open);
  return () => navigator.serviceWorker.removeEventListener('message', open);
}
