import { createStore } from '@/lib/store';

export type PushResult = 'granted' | 'denied' | 'full' | 'failed' | 'unsupported';

export const push = createStore({ token: null as string | null });
export const pushSupported = false;
export const enablePush = async (): Promise<PushResult> => 'unsupported';
export const disablePush = async () => {};
export const keepPushToken = () => () => {};
export const listenToNotifications = () => () => {};
