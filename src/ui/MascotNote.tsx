import { StyleSheet, View } from 'react-native';
import { space } from '@/theme/tokens';
import { Mascot } from './Mascot';

/** The mascot with what it introduces on its right. */
export function MascotNote({ height, children }: { height?: number; children: React.ReactNode }) {
  return (
    <View style={styles.row}>
      <Mascot height={height} />
      <View style={styles.text}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.x4, marginBottom: space.x3 },
  text: { flex: 1 },
});
