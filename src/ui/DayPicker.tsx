import { StyleSheet, View } from 'react-native';
import { strings } from '@/i18n';
import { radius, size, space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { Pressy } from './Pressy';
import { Txt } from './Txt';

/** Days of the week, 1 = Monday. */
export function DayPicker({ days, onChange }: { days: number[]; onChange: (days: number[]) => void }) {
  const palette = usePalette();
  return (
    <>
      <View role="group" accessibilityLabel={strings.rule.days} style={styles.days}>
        {strings.days.letters.map((letter, index) => {
          const day = index + 1;
          const selected = days.includes(day);
          return (
            <Pressy
              key={day}
              accessibilityRole="checkbox"
              accessibilityLabel={strings.days.long[index]}
              accessibilityState={{ checked: selected }}
              aria-checked={selected}
              onPress={() => onChange(selected ? days.filter((item) => item !== day) : [...days, day].sort())}
              style={[
                styles.day,
                { borderColor: selected ? palette.accent : palette.lineControl, backgroundColor: selected ? palette.accent : 'transparent' },
              ]}
            >
              <Txt token="bodyStrong" color={selected ? 'accentOn' : 'ink'}>
                {letter}
              </Txt>
            </Pressy>
          );
        })}
      </View>
      {days.length === 0 ? <Txt color="danger">{strings.rule.noDays}</Txt> : null}
    </>
  );
}

const styles = StyleSheet.create({
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: space.x1, marginBottom: space.x2 },
  // Seven of them fit on a 360 px screen.
  day: { flexGrow: 1, minWidth: 40, height: size.touch, borderWidth: 1.5, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
});
