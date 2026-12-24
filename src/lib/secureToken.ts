import * as SecureStore from 'expo-secure-store';

const slot = (key: string) => ({
  read: () => SecureStore.getItemAsync(key).catch(() => null),
  write: (value: string) => SecureStore.setItemAsync(key, value, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY }),
  clear: () => SecureStore.deleteItemAsync(key).catch(() => {}),
});

/** Refresh token of the session. */
export const secureToken = slot('navibee.refreshToken');
/** Refresh tokens of the sessions that ended here, and that the server must still be told about. */
export const endedTokens = slot('navibee.endedTokens');
