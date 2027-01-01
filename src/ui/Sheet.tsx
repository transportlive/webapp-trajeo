import { createContext, use, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { ViewStyle } from 'react-native';
import { Gesture, GestureDetector, ScrollView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { runOnJS } from 'react-native-worklets';
import { strings } from '@/i18n';
import type { LatLon } from '@/lib/geo';
import { edge, motion, radius, space } from '@/theme/tokens';
import { usePalette, useReducedMotion } from '@/theme/useTheme';
import { Pressy } from './Pressy';

/** Hidden: only the handle is left. */
export type SheetLevel = 'hidden' | 'peek' | 'half' | 'full';
const HANDLE_HEIGHT = 28;
const LEVELS: SheetLevel[] = ['hidden', 'peek', 'half', 'full'];

interface SheetControl {
  level: SheetLevel;
  setLevel: (level: SheetLevel) => void;
  /** True when the sheet is the left panel of a wide screen. */
  panel: boolean;
  setPeek: (height: number) => void;
  /** Opens the sheet of a point, as a long press on the map does. */
  choosePoint: (point: LatLon) => void;
  /** Closes the page of the sheet. */
  close: () => void;
}

export const SheetContext = createContext<SheetControl>({ level: 'half', setLevel: () => {}, panel: false, setPeek: () => {}, choosePoint: () => {}, close: () => {} });
export const useSheet = () => use(SheetContext);

export const sheetHeights = (available: number, peek: number): Record<SheetLevel, number> => ({
  hidden: HANDLE_HEIGHT,
  peek: Math.min(peek, available * 0.5),
  half: Math.max(Math.round(available * 0.52), peek),
  full: available,
});

/** The only sheet of the app. Never modal: the map stays usable above it. */
export function Sheet({ available, peek, level, onLevel, onDismiss, children, resetKey, gone }: {
  /** Height the sheet may take when fully open. */
  available: number;
  peek: number;
  level: SheetLevel;
  onLevel: (level: SheetLevel) => void;
  onDismiss?: () => void;
  children: React.ReactNode;
  /** A new value scrolls back to the top. */
  resetKey: string;
  /** The content is out of sight. */
  gone: boolean;
}) {
  const palette = usePalette();
  const reduced = useReducedMotion();
  const heights = sheetHeights(available, peek);
  const hidden = available - heights[level];
  const offset = useSharedValue(hidden);
  const start = useSharedValue(0);
  const peekHeight = heights.peek;

  useEffect(() => {
    offset.set(reduced ? withTiming(hidden, { duration: 0 }) : withSpring(hidden, motion.sheet));
  }, [hidden, offset, reduced]);

  // Where a mouse is let go of, the browser also reports a press on the handle.
  const dragged = useSharedValue(false);
  const settle = (translation: number, velocity: number) => {
    setTimeout(() => dragged.set(false), 100);
    const target = available - (hidden + translation) - velocity * 0.12;
    if (level === 'peek' && translation > 40 && target < peekHeight * 0.6 && onDismiss) {
      onDismiss();
      return;
    }
    // A long throw stops at the lowest level that says something: hiding everything is asked for from there.
    const within = level === 'hidden' || level === 'peek' ? LEVELS : LEVELS.slice(1);
    const nearest = [...within].sort((a, b) => Math.abs(heights[a] - target) - Math.abs(heights[b] - target))[0];
    if (nearest === level) offset.set(withSpring(hidden, motion.sheet));
    else onLevel(nearest);
  };

  const pan = Gesture.Pan()
    .activeOffsetY([-8, 8])
    .onStart(() => {
      start.set(offset.get());
      dragged.set(true);
    })
    .onUpdate((event) => {
      offset.set(Math.max(0, start.get() + event.translationY));
    })
    .onEnd((event) => {
      runOnJS(settle)(event.translationY, event.velocityY);
    });

  const animated = useAnimatedStyle(() => ({ transform: [{ translateY: offset.get() }] }));
  const step = (delta: number) => onLevel(LEVELS[Math.max(0, Math.min(LEVELS.length - 1, LEVELS.indexOf(level) + delta))]);

  // A slider is expected to answer to the arrows (web).
  const keyboard = {
    onKeyDown: (event: { key: string; preventDefault: () => void }) => {
      const delta = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[event.key];
      if (!delta) return;
      event.preventDefault();
      step(delta);
    },
  };

  return (
    <Animated.View
      style={[styles.sheet, { height: available, backgroundColor: palette.raised, borderColor: palette.lineSubtle }, animated]}
    >
      <GestureDetector gesture={pan}>
        <View>
          <Pressy
            accessibilityRole="adjustable"
            accessibilityLabel={strings.map.sheetHandle}
            aria-valuetext={strings.map.sheetLevels[level]}
            aria-valuemin={0}
            aria-valuemax={LEVELS.length - 1}
            aria-valuenow={LEVELS.indexOf(level)}
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={({ nativeEvent }) => step(nativeEvent.actionName === 'increment' ? 1 : -1)}
            onPress={() => {
              if (dragged.get()) return;
              onLevel(level === 'full' || level === 'hidden' ? 'peek' : level === 'half' ? 'full' : 'half');
            }}
            style={styles.handle}
            {...(keyboard as object)}
          >
            <View style={[styles.grabber, { backgroundColor: palette.lineControl }]} />
          </Pressy>
        </View>
      </GestureDetector>
      <SheetScroll resetKey={resetKey} gone={gone} contentStyle={{ paddingHorizontal: edge, paddingBottom: hidden + space.x5 }}>
        {children}
      </SheetScroll>
    </Animated.View>
  );
}

/**
 * Goes back to the top when the page changes. Remounting it with a `key` would
 * also remount the navigator inside and lose the page the user came from.
 */
export function SheetScroll({ children, resetKey, gone, contentStyle }: {
  children: React.ReactNode;
  resetKey: string;
  gone: boolean;
  contentStyle: ViewStyle;
}) {
  const scroll = useRef<ScrollView>(null);
  useEffect(() => scroll.current?.scrollTo({ y: 0, animated: false }), [resetKey]);
  return (
    <ScrollView ref={scroll} style={[styles.scroll, gone && styles.gone]} keyboardShouldPersistTaps="handled" contentContainerStyle={contentStyle}>
      {children}
    </ScrollView>
  );
}

/** Measures the first part of a page, which must stay visible at the lowest level. */
export function PeekArea({ children }: { children: React.ReactNode }) {
  const { setPeek } = useSheet();
  const [last, setLast] = useState(0);
  return (
    <View
      onLayout={({ nativeEvent }) => {
        const height = Math.ceil(nativeEvent.layout.height);
        // Zero while it is out of sight.
        if (height > 0 && Math.abs(height - last) > 1) {
          setLast(height);
          setPeek(height + HANDLE_HEIGHT + space.x3);
        }
      }}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    borderTopWidth: StyleSheet.hairlineWidth,
    boxShadow: '0 -2px 10px rgba(10,16,18,0.16)',
  },
  handle: { height: HANDLE_HEIGHT, alignItems: 'center', justifyContent: 'center' },
  grabber: { width: 36, height: 5, borderRadius: 3 },
  scroll: { flex: 1 },
  gone: { display: 'none' },
});
