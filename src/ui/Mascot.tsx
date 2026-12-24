import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import { brand } from '@/theme/tokens';
import { useScheme } from '@/theme/useTheme';
import picture from '../../assets/brand/mascot.webp';

const RATIO = 1063 / 1174;

/**
 * The mascot, always decorative: the text beside it says everything.
 * One per screen. Never on the map, in a bus or stop sheet, or next to an error.
 */
export function Mascot({ height = 96 }: { height?: number }) {
  const dark = useScheme() === 'dark';
  // Its dark arm and antennae would vanish on a dark page: a pale disc carries them.
  const inner = dark ? height * 0.76 : height;
  return (
    <View
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.box, { width: dark ? height : height * RATIO, height }, dark && { backgroundColor: brand.sky, borderRadius: height / 2 }]}
    >
      <Image source={picture} style={{ width: inner * RATIO, height: inner }} contentFit="contain" />
    </View>
  );
}

const styles = StyleSheet.create({ box: { flexShrink: 0, alignItems: 'center', justifyContent: 'center' } });
