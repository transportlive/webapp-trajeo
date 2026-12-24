import { useState } from 'react';
import { Platform, Pressable } from 'react-native';
import type { PressableProps, StyleProp, ViewStyle } from 'react-native';
import { usePalette } from '@/theme/useTheme';

export interface PressyProps extends Omit<PressableProps, 'style' | 'children'> {
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}

/** Pressable with the press feedback and the keyboard focus ring of the design. */
export function Pressy({ style, disabled, ...props }: PressyProps) {
  const palette = usePalette();
  const [focused, setFocused] = useState(false);
  const selected = props.accessibilityState?.selected;
  // The web version of React Native drops this state.
  const pressedState = Platform.OS === 'web' && selected !== undefined && !props.accessibilityRole ? { 'aria-pressed': selected } : null;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      {...props}
      {...pressedState}
      onFocus={(event) => {
        // Mouse focus on the web must not draw the ring.
        const target = event.target as unknown as { matches?: (selector: string) => boolean } | null;
        setFocused(Platform.OS !== 'web' || Boolean(target?.matches?.(':focus-visible')));
        props.onFocus?.(event);
      }}
      onBlur={(event) => {
        setFocused(false);
        props.onBlur?.(event);
      }}
      style={({ pressed }) => [
        style,
        pressed && { opacity: 0.7 },
        disabled && { opacity: 0.45 },
        Platform.OS === 'web' && { outlineWidth: 0 },
        focused && { outlineColor: palette.accent, outlineWidth: 3, outlineOffset: 2, outlineStyle: 'solid' },
      ]}
    />
  );
}
