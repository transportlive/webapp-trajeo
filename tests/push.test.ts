import * as Notifications from 'expo-notifications';
import { api } from '@/api';
import { ApiError, NetworkError, connectivity } from '@/api/client';
import { changePassword, session } from '@/api/session';
import { forgetAccount, renewPassword, signOutHere } from '@/features/account';
import { enablePush, keepPushToken, push, registerAgain } from '@/features/push';
import type { User } from '@/models/user';

jest.mock('@/lib/secureToken', () => jest.requireActual('@/lib/secureToken.web'));
jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  addPushTokenListener: jest.fn(),
  getDevicePushTokenAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  unregisterForNotificationsAsync: jest.fn(),
  dismissAllNotificationsAsync: jest.fn(async () => {}),
}));
jest.mock('@/api/session', () => ({ ...jest.requireActual('@/api/session'), changePassword: jest.fn() }));

// Read before the mocks are cleared: the module sets it once.
const [[handler]] = jest.mocked(Notifications.setNotificationHandler).mock.calls;
const isShown = async () => (await handler!.handleNotification({} as Notifications.Notification)).shouldShowBanner;
const unregister = jest.mocked(Notifications.unregisterForNotificationsAsync);

const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
const deviceToken = (data: string) => jest.mocked(Notifications.getDevicePushTokenAsync).mockResolvedValue({ type: 'ios', data });
const signedInAs = (id: string) => session.set({ status: 'signedIn', user: { id } as User });
const registered = (token: string | null) => push.set({ token, account: token && 'a', leaving: false });
let addDevice: jest.SpyInstance;
const sent = () => addDevice.mock.calls.map(([token]) => token);
let roll: (token: { type: 'ios'; data: string }) => void;
const remove = jest.fn();
let stop = () => {};

beforeEach(() => {
  addDevice = jest.spyOn(api, 'addDevice').mockResolvedValue(undefined);
  unregister.mockReset().mockResolvedValue(undefined);
  jest.mocked(Notifications.addPushTokenListener).mockImplementation((listener) => {
    roll = listener as typeof roll;
    return { remove };
  });
  deviceToken('first');
  signedInAs('a');
});
afterEach(() => {
  stop();
  jest.restoreAllMocks();
});

describe('token of the notifications', () => {
  it('is left alone while it is the same', async () => {
    registered('first');
    stop = keepPushToken();
    await settle();
    stop();
    expect(addDevice).not.toHaveBeenCalled();
    expect(remove).toHaveBeenCalled();
  });

  it('is sent again when the system changed it between two launches, or while the app runs', async () => {
    registered('first');
    deviceToken('second');
    stop = keepPushToken();
    await settle();
    expect(sent()).toEqual(['second']);
    roll({ type: 'ios', data: 'third' });
    await settle();
    expect(sent()).toEqual(['second', 'third']);
    expect(push.get().token).toBe('third');
  });

  it('stays the old one while the server cannot be told, and is sent when the network is back', async () => {
    registered('first');
    deviceToken('second');
    connectivity.set({ offline: true });
    addDevice.mockRejectedValueOnce(new NetworkError('offline'));
    stop = keepPushToken();
    await settle();
    expect(push.get().token).toBe('first');
    connectivity.set({ offline: false });
    await settle();
    expect(push.get().token).toBe('second');
  });

  it('is never asked for a user without notifications', async () => {
    registered(null);
    stop = keepPushToken();
    roll({ type: 'ios', data: 'second' });
    await settle();
    expect(addDevice).not.toHaveBeenCalled();
    expect(push.get().token).toBeNull();
  });
});

describe('the phone and its account', () => {
  it('shows nothing more after a sign-out without a network, and unregisters when it can', async () => {
    registered('first');
    expect(await isShown()).toBe(true);
    connectivity.set({ offline: true });
    unregister.mockRejectedValueOnce(new Error('offline'));
    await signOutHere();
    await settle();
    expect(session.get().status).toBe('signedOut');
    expect(await isShown()).toBe(false);
    expect(Notifications.dismissAllNotificationsAsync).toHaveBeenCalled();
    expect(push.get()).toEqual({ token: null, account: 'a', leaving: true });
    connectivity.set({ offline: false });
    await settle();
    expect(unregister).toHaveBeenCalledTimes(2);
    expect(push.get().leaving).toBe(false);
  });

  it('comes back with the same account, never with another one', async () => {
    registered('first');
    await signOutHere();
    signedInAs('b');
    await registerAgain();
    await settle();
    expect(addDevice).not.toHaveBeenCalled();
    signedInAs('a');
    await registerAgain();
    await settle();
    expect(sent()).toEqual(['first']);
    expect(await isShown()).toBe(true);
  });

  it('is registered again for the session that follows a password change', async () => {
    registered('first');
    jest.mocked(changePassword).mockImplementationOnce(async () => {
      await settle();
      expect(addDevice).not.toHaveBeenCalled();
    });
    await renewPassword('old', 'new');
    await settle();
    expect(changePassword).toHaveBeenCalledWith('old', 'new');
    expect(sent()).toEqual(['first']);
    expect(push.get().token).toBe('first');
  });

  it('is forgotten with a deleted account', async () => {
    registered('first');
    await forgetAccount();
    await settle();
    expect(push.get()).toEqual({ token: null, account: null, leaving: false });
  });

  it('is not asked again and again when the server refuses it', async () => {
    registered('first');
    addDevice.mockRejectedValue(new ApiError(409, 'conflict', ''));
    connectivity.set({ offline: true });
    await registerAgain();
    await settle();
    connectivity.set({ offline: false });
    await settle();
    expect(addDevice).toHaveBeenCalledTimes(1);
  });
});

it('tells a full list of phones from another failure', async () => {
  addDevice.mockRejectedValueOnce(new ApiError(409, 'conflict', '')).mockRejectedValueOnce(new Error('offline'));
  expect(await enablePush()).toBe('full');
  expect(await enablePush()).toBe('failed');
});
