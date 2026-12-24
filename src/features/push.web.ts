import { createStore } from '@/lib/store';

export type PushResult = 'granted' | 'denied' | 'full' | 'failed' | 'unsupported';

export const push = createStore({ token: null as string | null, account: null as string | null });
export const pushSupported = false;
export const enablePush = async (): Promise<PushResult> => 'unsupported';
export const finishLeaving = async () => {};
export const leavePush = async () => {};
export const registerAgain = async () => {};
export const keepPushToken = () => () => {};
export const listenToNotifications = () => () => {};
