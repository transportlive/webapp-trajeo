import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';

const TAG = 'display';

/** Keeps the screen on until the function it gives is called. */
export function keepAwake(): () => void {
  activateKeepAwakeAsync(TAG).catch(() => {});
  return () => void deactivateKeepAwake(TAG).catch(() => {});
}
