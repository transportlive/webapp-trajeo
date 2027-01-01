import { StyleSheet, View } from 'react-native';
import { radius, size, space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { Pressy } from './Pressy';
import { spokenIn, Txt } from './Txt';

interface Option<T> {
  value: T;
  label: string;
  /** Full wording when the label is short. */
  spoken?: string;
  /** When the label is in another language than the page. */
  lang?: string;
}

/** Exclusive choice. Wraps instead of truncating. */
export function Segmented<T extends string | number>({ options, value, onChange, label }: {
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  const palette = usePalette();
  return (
    <View role="radiogroup" accessibilityLabel={label} style={[styles.track, { backgroundColor: palette.sunken }]}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressy
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            aria-checked={selected}
            accessibilityLabel={option.spoken ?? option.label}
            onPress={() => onChange(option.value)}
            style={[styles.segment, selected && { backgroundColor: palette.raised, borderColor: palette.accent }]}
          >
            <Txt token="label" color={selected ? 'accent' : 'ink'} style={styles.text} {...spokenIn(option.lang)}>
              {option.label}
            </Txt>
          </Pressy>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', flexWrap: 'wrap', borderRadius: radius.control, padding: 2 },
  segment: {
    flexGrow: 1,
    flexBasis: 0,
    minWidth: 64,
    minHeight: size.touch - 4,
    paddingHorizontal: space.x2,
    paddingVertical: space.x1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control - 2,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  text: { textAlign: 'center' },
});
