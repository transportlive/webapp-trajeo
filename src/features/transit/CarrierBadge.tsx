import { StyleSheet, View } from 'react-native';
import { useCarrier } from '@/features/carriers';
import { strings } from '@/i18n';
import { getBadgeColors } from '@/theme/signColors';
import { radius } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { Txt } from '@/ui/Txt';

/** Short name of a transport company on its colour. Its logo is never used: it belongs to the company. */
export function CarrierBadge({ carrierId, large }: { carrierId: string | null | undefined; large?: boolean }) {
  const palette = usePalette();
  const carrier = useCarrier(carrierId);
  if (!carrier) return null;
  const { background, text } = getBadgeColors(carrier.color, carrier.textColor);
  return (
    <View
      accessibilityLabel={strings.carriers.spoken(carrier.name)}
      // The edge keeps it visible when the colour is close to the page.
      style={[styles.badge, large && styles.large, { backgroundColor: background, borderColor: palette.lineControl }]}
    >
      <Txt token="label" style={[styles.text, { color: text }]}>
        {carrier.shortName}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { alignSelf: 'center', borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.sign, paddingHorizontal: 5, paddingVertical: 1 },
  large: { paddingHorizontal: 8, paddingVertical: 3 },
  text: { fontSize: 13, lineHeight: 17 },
});
