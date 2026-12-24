import * as SecureStore from 'expo-secure-store';

const KEY = 'navibee.deviceId';

/** Kept in the secure storage of the phone: with it, a known device is not slowed down at sign-in. */
export const deviceIdStore = {
  read: () => SecureStore.getItemAsync(KEY).catch(() => null),
  write: (id: string) => SecureStore.setItemAsync(KEY, id, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY }),
};
