import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-worklets';
import type { Palette } from '@/theme/tokens';
import { size, space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { Txt } from './Txt';

const THUMB = 28;
const KEYS: Record<string, [direction: 1 | -1, big: boolean]> = {
  ArrowLeft: [-1, false],
  ArrowDown: [-1, false],
  ArrowRight: [1, false],
  ArrowUp: [1, false],
  PageDown: [-1, true],
  PageUp: [1, true],
};

/** One value on a track: drag, tap, arrow keys, or the steps of a screen reader. */
export function Slider({ label, valueText, ratio, ends, color, onStart, onMove, onEnd, onStep }: {
  label: string;
  valueText: string;
  /** Position of the thumb, 0 to 1. */
  ratio: number;
  ends: [string, string];
  color: keyof Palette;
  onStart?: () => void;
  onMove: (ratio: number) => void;
  onEnd?: () => void;
  onStep: (direction: 1 | -1, big: boolean) => void;
}) {
  const palette = usePalette();
  const [width, setWidth] = useState(0);
  const usable = Math.max(1, width - THUMB);
  const left = Math.max(0, Math.min(1, ratio)) * usable;
  const start = () => onStart?.();
  const end = () => onEnd?.();
  const moveTo = (x: number) => onMove(Math.max(0, Math.min(1, (x - THUMB / 2) / usable)));

  const pan = Gesture.Pan()
    .minDistance(0)
    .onBegin((event) => {
      runOnJS(start)();
      runOnJS(moveTo)(event.x);
    })
    .onUpdate((event) => {
      runOnJS(moveTo)(event.x);
    })
    .onFinalize(() => {
      runOnJS(end)();
    });

  const keyboard = {
    tabIndex: 0,
    onKeyDown: (event: { key: string; preventDefault: () => void }) => {
      const step = KEYS[event.key];
      if (!step) return;
      event.preventDefault();
      onStep(...step);
    },
  };

  return (
    <View style={styles.block}>
      <GestureDetector gesture={pan}>
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={label}
          aria-valuetext={valueText}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(ratio * 100)}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={({ nativeEvent }) => onStep(nativeEvent.actionName === 'increment' ? 1 : -1, true)}
          onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
          style={styles.touch}
          {...(keyboard as object)}
        >
          <View style={[styles.track, { backgroundColor: palette.sunken, borderColor: palette.lineControl }]} />
          <View style={[styles.done, { width: left + THUMB / 2, backgroundColor: palette[color] }]} />
          <View style={[styles.thumb, { left, backgroundColor: palette[color], borderColor: palette.raised }]} />
        </View>
      </GestureDetector>
      <View style={styles.ends}>
        {ends.map((text, index) => (
          <Txt key={index} token="label" color="inkSecondary">
            {text}
          </Txt>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { marginVertical: space.x2 },
  touch: { height: size.touch, justifyContent: 'center' },
  track: { height: 10, borderRadius: 3, borderWidth: 1 },
  done: { position: 'absolute', left: 0, height: 10, borderRadius: 3 },
  thumb: { position: 'absolute', width: THUMB, height: THUMB, borderRadius: 6, borderWidth: 3 },
  ends: { flexDirection: 'row', justifyContent: 'space-between' },
});
