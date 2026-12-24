import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'navibee.installed';

/**
 * True once per installation. iOS keeps its keychain when an app is removed, but not this storage.
 * False when it cannot be written down: otherwise every launch would look like the first one.
 */
export async function isFirstLaunch(): Promise<boolean> {
  try {
    if (await AsyncStorage.getItem(KEY)) return false;
    await AsyncStorage.setItem(KEY, '1');
    return true;
  } catch {
    return false;
  }
}
