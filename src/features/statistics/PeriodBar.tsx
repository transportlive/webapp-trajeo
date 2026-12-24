import { StyleSheet, View } from 'react-native';
import { strings } from '@/i18n';
import { periodDates, periodName, unitOf } from '@/lib/statistics';
import type { PeriodUnit, StatisticsReport } from '@/models/statistics';
import { space } from '@/theme/tokens';
import { IconButton } from '@/ui/Button';
import { ChevronLeft, ChevronRight } from '@/ui/icons';
import { Segmented } from '@/ui/Segmented';
import { Meta, Txt } from '@/ui/Txt';

const UNITS: PeriodUnit[] = ['day', 'week', 'month', 'year'];

/** How long, and which one. `units` = the periods to show when another length is chosen. */
export function PeriodBar({ period, report, units, onChange }: {
  period: string;
  report: StatisticsReport | undefined;
  units: Record<PeriodUnit, string>;
  onChange: (period: string) => void;
}) {
  const texts = strings.statistics;
  const { previous = null, next = null } = report?.navigation ?? {};
  const step = (target: string | null, action: string, icon: typeof ChevronLeft) => (
    <IconButton label={target ? texts.goTo(action, periodName(target)) : action} icon={icon} disabled={!target} onPress={() => target && onChange(target)} />
  );
  const dates = report ? periodDates(report.period) : null;
  return (
    <View>
      <Segmented
        label={texts.unit}
        value={unitOf(period) ?? 'month'}
        onChange={(unit) => onChange(units[unit])}
        options={UNITS.map((unit) => ({ value: unit, label: texts.units[unit] }))}
      />
      <View style={styles.row}>
        {step(previous, texts.previous, ChevronLeft)}
        <View style={styles.name} accessibilityLiveRegion="polite">
          <Txt token="heading" heading style={styles.text}>
            {periodName(period)}
          </Txt>
          {dates ? <Meta style={styles.text}>{dates}</Meta> : null}
        </View>
        {step(next, texts.next, ChevronRight)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.x1, marginVertical: space.x2, minHeight: 60 },
  name: { flex: 1 },
  text: { textAlign: 'center' },
});
