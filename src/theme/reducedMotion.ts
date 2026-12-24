import { AccessibilityInfo } from 'react-native';
import { createStore } from '@/lib/store';

/**
 * One listener for the whole app. On the web, react-native-web indexes its
 * listeners by their source text, so that removing one per component leaves
 * all the others behind.
 */
const motionSetting = createStore({ reduced: false });
let started = false;

function start() {
  if (started) return;
  started = true;
  const update = (reduced: boolean) => motionSetting.set({ reduced });
  void AccessibilityInfo.isReduceMotionEnabled().then(update);
  AccessibilityInfo.addEventListener('reduceMotionChanged', update);
}

export const reducedMotion = {
  ...motionSetting,
  subscribe: (listener: () => void) => {
    start();
    return motionSetting.subscribe(listener);
  },
};
