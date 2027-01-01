import { StyleSheet, Text, View } from 'react-native';
import { groupsOf } from '@/lib/televisionCode';
import { fonts, radius } from '@/theme/tokens';
import type { Palette } from '@/theme/tokens';

/** A code in large tiles, the same on the television and in the hand of the person who compares them. */
export function CodeTiles({ code, label, size, palette }: { code: string; label: string; size: number; palette: Palette }) {
  return (
    <View accessible role="img" accessibilityLabel={label} style={[styles.row, { gap: size * 0.45 }]}>
      {groupsOf(code).map((group, index) => (
        <View key={index} style={[styles.row, { gap: size * 0.1 }]}>
          {[...group].map((letter, place) => (
            <View key={place} style={[styles.tile, { width: size, height: size * 1.25, borderColor: palette.lineControl, backgroundColor: palette.raised }]}>
              <Text allowFontScaling={false} style={{ fontFamily: fonts.bold, fontSize: size * 0.85, lineHeight: size * 1.05, color: palette.ink }}>
                {letter}
              </Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  tile: { borderWidth: 1, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
});
