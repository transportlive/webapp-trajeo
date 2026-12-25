import { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { qrOf } from '@/lib/qr';

/** Free modules around the code: readers need them. */
const QUIET = 4;

/** Always dark on white, whatever the theme: many readers know nothing else. Draws nothing when the text is too long. */
export function QrCode({ text, size, label }: { text: string; size: number; label: string }) {
  const grid = useMemo(() => qrOf(text), [text]);
  if (!grid) return null;
  const side = grid.length + 2 * QUIET;
  const path = grid.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x + QUIET} ${y + QUIET}h1v1h-1z` : ''))).join('');
  return (
    <View accessible role="img" accessibilityLabel={label} style={{ width: size, height: size, backgroundColor: '#FFFFFF' }}>
      <Svg width={size} height={size} viewBox={`0 0 ${side} ${side}`}>
        <Path d={path} fill="#000000" />
      </Svg>
    </View>
  );
}
