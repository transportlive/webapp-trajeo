import { ChevronLeft } from '@/ui/icons';
import { StyleSheet, View } from 'react-native';
import type { CrowdingLevel } from '@/models/vehicle';
import { strings } from '@/i18n';
import { delayState, formatAge, formatDelay, formatVehicleDelay, freshnessOf } from '@/lib/time';
import type { Palette } from '@/theme/tokens';
import { radius } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { Txt } from './Txt';

const colors: Record<ReturnType<typeof delayState>, keyof Palette> = {
  onTime: 'ink',
  late: 'late',
  veryLate: 'raised',
  early: 'early',
  unknown: 'inkSecondary',
};

/** The word always says the state; colour and shape only support it. */
export function DelayText({ delay, cancelled, vehicle }: { delay: number | null | undefined; cancelled?: boolean; vehicle?: boolean }) {
  const palette = usePalette();
  if (cancelled) {
    return (
      <Txt token="label" color="danger">
        {strings.delay.canceled}
      </Txt>
    );
  }
  const state = delayState(delay);
  const text = (
    <Txt token={state === 'onTime' || state === 'unknown' ? 'meta' : 'label'} color={colors[state]}>
      {vehicle ? formatVehicleDelay(delay) : formatDelay(delay)}
    </Txt>
  );
  if (state === 'veryLate') return <View style={[styles.tag, { backgroundColor: palette.late }]}>{text}</View>;
  if (state === 'early') {
    return (
      <View style={styles.inline}>
        <ChevronLeft size={14} strokeWidth={2.5} color={palette.early} />
        {text}
      </View>
    );
  }
  return text;
}

/** Age of a position, from the time of the fix and not of the download. */
export function FreshnessLabel({ positionTime, now }: { positionTime: number; now: number }) {
  const age = now - positionTime;
  const state = freshnessOf(age);
  return (
    <Txt token="meta" color={state === 'live' ? 'ink' : 'inkSecondary'}>
      {state === 'stale' || state === 'lost' ? strings.freshness.stale(formatAge(age)) : formatAge(age)}
    </Txt>
  );
}

export function CrowdingBars({ level }: { level: CrowdingLevel }) {
  const palette = usePalette();
  return (
    <View style={styles.bars} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      {[1, 2, 3].map((step) => (
        <View
          key={step}
          style={[styles.bar, { borderColor: palette.ink, backgroundColor: step <= level ? palette.ink : 'transparent' }]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  tag: { alignSelf: 'flex-start', paddingHorizontal: 6, paddingVertical: 1, borderRadius: radius.sign },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  bars: { flexDirection: 'row', gap: 3 },
  bar: { width: 9, height: 18, borderWidth: 1.5, borderRadius: 2 },
});
