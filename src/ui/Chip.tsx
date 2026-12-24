import { StyleSheet } from 'react-native';
import { radius, space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { Check } from './icons';
import { Pressy } from './Pressy';

/** A filter that can be put on and taken off. A tick and a thick edge tell the state to the eye, its role to a screen reader. */
export function Chip({ label, selected, onPress, children }: { label: string; selected: boolean; onPress: () => void; children: React.ReactNode }) {
  const palette = usePalette();
  return (
    <Pressy
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, { borderColor: selected ? palette.accent : palette.lineSubtle, backgroundColor: selected ? palette.accentSoft : 'transparent' }]}
    >
      {selected ? <Check size={16} strokeWidth={3} color={palette.accent} /> : null}
      {children}
    </Pressy>
  );
}

/** Chips side by side, on as many lines as needed. */
export const chipRow = { flexDirection: 'row', flexWrap: 'wrap', gap: space.x2, marginVertical: space.x2 } as const;

const styles = StyleSheet.create({
  chip: { minWidth: 48, minHeight: 48, paddingVertical: 5, paddingHorizontal: space.x2, borderWidth: 2, borderRadius: radius.control, flexDirection: 'row', gap: 5, alignItems: 'center', justifyContent: 'center' },
});
