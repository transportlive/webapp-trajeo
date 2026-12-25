import { createContext, use } from 'react';
import { Text, View } from 'react-native';
import type { TextStyle } from 'react-native';
import { getSignColors } from '@/theme/signColors';
import type { Palette, Scheme } from '@/theme/tokens';
import { fonts, palettes } from '@/theme/tokens';
import { strings } from '@/i18n';
import type { Frame } from '@/lib/display';
import type { Route } from '@/models/route';

interface Look extends Frame {
  scheme: Scheme;
  palette: Palette;
}
/** A board has its own theme and its own scale: neither comes from the device. */
export const DisplayLook = createContext<Look>({ unit: 1, portrait: false, scheme: 'light', palette: palettes.light });
export const useLook = () => use(DisplayLook);

type Font = keyof typeof fonts;

/** Text of a screen, in points of the 1920 by 1080 design. */
export function Say({ children, size, font = 'regular', color = 'ink', lines = 1, style }: {
  children: React.ReactNode;
  size: number;
  font?: Font;
  color?: keyof Palette;
  lines?: number;
  style?: TextStyle;
}) {
  const { unit, palette } = useLook();
  return (
    <Text
      numberOfLines={lines}
      allowFontScaling={false}
      style={[{ fontFamily: fonts[font], fontSize: size * unit, lineHeight: size * 1.18 * unit, color: palette[color] }, style]}
    >
      {children}
    </Text>
  );
}

/** The same sign as in the app, at the scale of the screen. */
export function BigSign({ route, size = 64 }: { route: Pick<Route, 'shortName' | 'color'> | undefined; size?: number }) {
  const { unit, scheme } = useLook();
  const { body, text, outline } = getSignColors(route?.color, scheme);
  const name = route?.shortName ?? '?';
  // "Museum" beside "4": a long name gets smaller letters, not a wider sign.
  const letters = size * (name.length > 6 ? 0.42 : name.length > 4 ? 0.56 : 0.8);
  return (
    <View
      accessibilityLabel={strings.common.line(name)}
      style={{
        width: size * 2.1 * unit,
        height: size * 1.12 * unit,
        borderRadius: 6 * unit,
        borderWidth: outline ? Math.max(1, 2.5 * unit) : 0,
        borderColor: outline ?? body,
        backgroundColor: body,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text numberOfLines={1} allowFontScaling={false} style={{ fontFamily: fonts.condensedHeavy, fontSize: letters * unit, lineHeight: letters * 1.1 * unit, color: text }}>
        {name}
      </Text>
    </View>
  );
}

export function Rule() {
  const { unit, palette } = useLook();
  return <View style={{ height: Math.max(1, 2 * unit), backgroundColor: palette.lineSubtle }} />;
}
