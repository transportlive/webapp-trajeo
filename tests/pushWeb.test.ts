import { api } from '@/api';
import { session } from '@/api/session';
import { serverConfig } from '@/features/config';
import { disablePush, enablePush, forgetPush, leavePush, push, registerAgain } from '@/features/push.web';
import type { User } from '@/models/user';

const KEY = 'BAECAw';
const bytes = (...values: number[]) => new Uint8Array(values).buffer;
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
const signedInAs = (id: string | null) => session.set(id ? { status: 'signedIn', user: { id } as User } : { status: 'signedOut', user: null });

let held: any;
let permission: string;
const subscriptionOf = (key: ArrayBuffer) => ({
  endpoint: 'https://push.example/1',
  options: { applicationServerKey: key },
  toJSON: () => ({ endpoint: 'https://push.example/1', keys: { p256dh: 'p', auth: 'a' } }),
  unsubscribe: jest.fn(async () => {
    held = null;
    return true;
  }),
});
const subscribe = jest.fn(async ({ applicationServerKey }: any) => (held = subscriptionOf(applicationServerKey.buffer)));
let add: jest.SpyInstance;

beforeEach(async () => {
  await push.ready;
  held = null;
  permission = 'granted';
  const pushManager = { getSubscription: async () => held, subscribe };
  const registration = { pushManager, getNotifications: async () => [] };
  const serviceWorker = { register: jest.fn(async () => registration), ready: Promise.resolve(registration), getRegistration: async () => registration };
  const Notification = { get permission() { return permission; }, requestPermission: async () => permission };
  Object.assign(globalThis, { Notification, PushManager: class {} });
  Object.assign(globalThis.window, { Notification, PushManager: class {} });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { serviceWorker, userAgent: 'test', maxTouchPoints: 0 } });
  serverConfig.set({ config: { webPushKey: KEY } as never });
  push.set({ account: null });
  forgetPush();
  signedInAs('a');
  subscribe.mockClear();
  add = jest.spyOn(api, 'addBrowser').mockResolvedValue(undefined);
  jest.spyOn(api, 'removeBrowser').mockResolvedValue(undefined);
});
afterEach(() => jest.restoreAllMocks());

describe('notifications of a browser', () => {
  it('asks, subscribes, and tells the server', async () => {
    expect(await enablePush()).toBe('granted');
    expect(add).toHaveBeenCalledWith(expect.objectContaining({ endpoint: 'https://push.example/1' }));
    expect(push.get()).toEqual({ account: 'a' });
  });
  it('leaves everything as it was after a refusal, or without a key', async () => {
    permission = 'denied';
    expect(await enablePush()).toBe('denied');
    serverConfig.set({ config: { webPushKey: null } as never });
    expect(await enablePush()).toBe('unsupported');
    expect(subscribe).not.toHaveBeenCalled();
  });
  it('subscribes again when the key of the server changed', async () => {
    held = subscriptionOf(bytes(9, 9, 9, 9));
    const { unsubscribe } = held;
    await enablePush();
    expect(unsubscribe).toHaveBeenCalled();
    expect(subscribe).toHaveBeenCalledTimes(1);
  });
  it('goes on for the same account at its next session', async () => {
    held = subscriptionOf(bytes(4, 1, 2, 3));
    push.set({ account: 'a' });
    await registerAgain();
    await settle();
    expect(add).toHaveBeenCalledTimes(1);
    expect(subscribe).not.toHaveBeenCalled();
  });
  it('stops for another person on the same browser', async () => {
    held = subscriptionOf(bytes(4, 1, 2, 3));
    push.set({ account: 'a' });
    signedInAs('b');
    await registerAgain();
    await settle();
    expect(held).toBeNull();
    expect(add).not.toHaveBeenCalled();
  });
  it('ends with a sign-out and with the button, even when the server does not answer', async () => {
    await enablePush();
    await leavePush();
    expect(held).toBeNull();
    await enablePush();
    jest.mocked(api.removeBrowser).mockRejectedValue(new Error('no network'));
    expect(await disablePush()).toBe(true);
    expect(held).toBeNull();
    expect(push.get()).toEqual({ account: null });
  });
});
