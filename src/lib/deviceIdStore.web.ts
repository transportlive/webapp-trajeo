import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'navibee.deviceId';

/** A browser has no secure storage. This id opens nothing by itself. */
export const deviceIdStore = {
  read: () => AsyncStorage.getItem(KEY),
  write: (id: string) => AsyncStorage.setItem(KEY, id),
};
