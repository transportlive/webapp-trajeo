import * as Notifications from 'expo-notifications';
import { api } from '@/api';
import { ApiError } from '@/api/client';
import { enablePush, keepPushToken, push } from '@/features/push';

jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  addPushTokenListener: jest.fn(),
  getDevicePushTokenAsync: jest.fn(),
  getPermissionsAsync: jest.fn(async () => ({ granted: true })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
}));

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const deviceToken = (data: string) => jest.mocked(Notifications.getDevicePushTokenAsync).mockResolvedValue({ type: 'ios', data });
let addDevice: jest.SpyInstance;
let roll: (token: { type: 'ios'; data: string }) => void;
const remove = jest.fn();

beforeEach(() => {
  addDevice = jest.spyOn(api, 'addDevice').mockResolvedValue(undefined);
  jest.mocked(Notifications.addPushTokenListener).mockImplementation((listener) => {
    roll = listener as typeof roll;
    return { remove };
  });
  deviceToken('first');
});
afterEach(() => jest.restoreAllMocks());

describe('token of the notifications', () => {
  it('is left alone while it is the same', async () => {
    push.set({ token: 'first' });
    keepPushToken()();
    await settle();
    expect(addDevice).not.toHaveBeenCalled();
    expect(remove).toHaveBeenCalled();
  });

  it('is sent again when the system changed it between two launches, or while the app runs', async () => {
    push.set({ token: 'first' });
    deviceToken('second');
    keepPushToken();
    await settle();
    expect(addDevice.mock.calls.map(([token]) => token)).toEqual(['second']);
    roll({ type: 'ios', data: 'third' });
    await settle();
    expect(addDevice.mock.calls.map(([token]) => token)).toEqual(['second', 'third']);
    expect(push.get().token).toBe('third');
  });

  it('stays the old one when the server could not be told, for another try at the next launch', async () => {
    push.set({ token: 'first' });
    deviceToken('second');
    addDevice.mockRejectedValue(new Error('offline'));
    keepPushToken();
    await settle();
    expect(push.get().token).toBe('first');
  });

  it('is never asked for a user without notifications', async () => {
    push.set({ token: null });
    keepPushToken();
    roll({ type: 'ios', data: 'second' });
    await settle();
    expect(addDevice).not.toHaveBeenCalled();
    expect(push.get().token).toBeNull();
  });
});

it('tells a full list of phones from another failure', async () => {
  addDevice.mockRejectedValueOnce(new ApiError(409, 'conflict', '')).mockRejectedValueOnce(new Error('offline'));
  expect(await enablePush()).toBe('full');
  expect(await enablePush()).toBe('failed');
});
