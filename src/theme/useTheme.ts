import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform, useColorScheme, useWindowDimensions } from 'react-native';
import { useStore } from '@/lib/store';
import { reducedMotion } from './reducedMotion';
import type { Palette, Scheme } from './tokens';
import { WIDE_BREAKPOINT, palettes } from './tokens';

export function useScheme(): Scheme {
  return useColorScheme() === 'dark' ? 'dark' : 'light';
}

export function usePalette(): Palette {
  return palettes[useScheme()];
}

export const useReducedMotion = () => useStore(reducedMotion, (state) => state.reduced);

export function useScreenReader(): boolean {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    // Browsers do not tell; react-native-web always answers yes.
    if (Platform.OS === 'web') return;
    let current = true;
    void AccessibilityInfo.isScreenReaderEnabled().then((value) => current && setEnabled(value));
    const subscription = AccessibilityInfo.addEventListener('screenReaderChanged', setEnabled);
    return () => {
      current = false;
      subscription.remove();
    };
  }, []);
  return enabled;
}

/** Layout class: wide screens show the sheet as a left panel. */
export function useLayout() {
  const { width, height, fontScale } = useWindowDimensions();
  return { width, height, wide: width >= WIDE_BREAKPOINT, largeText: fontScale > 1.5, fontScale };
}

/** The signs of the map have three sizes that follow the system text size. */
export const signScaleFor = (fontScale: number) => (fontScale >= 1.5 ? 1.6 : fontScale >= 1.2 ? 1.3 : 1);
