import * as SecureStore from 'expo-secure-store';

const KEY = 'navibee.refreshToken';

export const secureToken = {
  read: () => SecureStore.getItemAsync(KEY).catch(() => null),
  write: (token: string) =>
    SecureStore.setItemAsync(KEY, token, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY }),
  clear: () => SecureStore.deleteItemAsync(KEY).catch(() => {}),
};
