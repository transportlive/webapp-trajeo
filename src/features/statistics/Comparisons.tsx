import { StyleSheet, View } from 'react-native';
import { strings } from '@/i18n';
import { colon } from '@/i18n/formats';
import { compare, formatShare, periodName, periodShortName } from '@/lib/statistics';
import type { PeriodComparison, StatisticsReport } from '@/models/statistics';
import { radius, size, space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { LinkButton } from '@/ui/Button';
import { Check, TriangleAlert } from '@/ui/icons';
import { Pressy } from '@/ui/Pressy';
import { Divided, SectionTitle } from '@/ui/Rows';
import { Meta, Txt } from '@/ui/Txt';

/** A period with its share as a bar. Bars all start at zero, so that their lengths compare. */
function ComparisonRow({ item, report, selected, onPress }: {
  item: PeriodComparison;
  report: StatisticsReport;
  selected: boolean;
  onPress?: () => void;
}) {
  const palette = usePalette();
  const texts = strings.statistics;
  const { period, figures } = item;
  const own = period.id === report.period.id;
  const share = figures?.onTimeShare ?? null;
  const value = share === null ? (figures ? texts.unknown : texts.notObserved) : formatShare(share);
  const { difference, warning } = own ? { difference: null, warning: null } : compare(report.figures, item);
  const detail = [own ? texts.shown : selected ? texts.superposed : null, difference].filter(Boolean).join(', ');
  const content = (
    <>
      <View style={styles.line}>
        <Txt token={own ? 'bodyStrong' : 'body'} style={styles.name}>
          {periodShortName(period.id)}
        </Txt>
        <View style={[styles.track, { backgroundColor: palette.sunken }]}>
          {share === null ? null : <View style={[styles.fill, { width: `${share * 100}%`, backgroundColor: own ? palette.ink : palette.inkSecondary }]} />}
        </View>
        <Txt token="bodyStrong" style={styles.value}>
          {value}
        </Txt>
      </View>
      {detail ? (
        <View style={styles.detail}>
          {selected ? <Check size={16} strokeWidth={3} color={palette.accent} /> : null}
          <Meta style={styles.shrink}>{detail}</Meta>
        </View>
      ) : null}
      {warning ? (
        <View style={styles.detail}>
          <TriangleAlert size={16} strokeWidth={2} color={palette.late} />
          <Meta color="ink" style={styles.shrink}>
            {warning}
          </Meta>
        </View>
      ) : null}
    </>
  );
  const label = [`${periodName(period.id)}${colon()} ${value}${share === null ? '' : ` ${texts.onTime}`}`, detail, warning].filter(Boolean).join(', ');
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={label} style={styles.row}>
        {content}
      </View>
    );
  }
  return (
    <Pressy accessibilityLabel={label} accessibilityHint={texts.compareHint} accessibilityState={{ selected }} onPress={onPress} style={[styles.row, selected && { backgroundColor: palette.accentSoft }]}>
      {content}
    </Pressy>
  );
}

/** The period before, and the same one of every known year. */
export function Comparisons({ report, against, onAgainst, onOpen }: {
  report: StatisticsReport;
  /** Period laid over the charts. */
  against: string | null;
  onAgainst: (period: string | null) => void;
  onOpen: (period: string) => void;
}) {
  const texts = strings.statistics;
  const { unit } = report.period;
  // For a year, the one before is in the list below.
  const previous = unit === 'year' ? null : report.previous;
  const others = report.years.filter(({ period }) => period.id !== report.period.id);
  const row = (item: PeriodComparison) => {
    const { id } = item.period;
    const usable = id !== report.period.id && item.figures !== null;
    return (
      <Divided key={id}>
        <ComparisonRow item={item} report={report} selected={id === against} onPress={usable ? () => onAgainst(id === against ? null : id) : undefined} />
      </Divided>
    );
  };
  return (
    <View>
      <SectionTitle>{texts.compare}</SectionTitle>
      {previous || others.length ? <Meta>{[texts.compareHint, report.period.complete ? null : texts.partOnly].filter(Boolean).join(' ')}</Meta> : null}
      {previous ? (
        <>
          <Txt token="label" style={styles.title}>
            {texts.comparePrevious[unit]}
          </Txt>
          {row(previous)}
        </>
      ) : null}
      <Txt token="label" style={styles.title}>
        {texts.compareYears[unit]}
      </Txt>
      {report.years.map(row)}
      {others.length ? null : <Meta style={styles.note}>{texts.oneYear}</Meta>}
      {against ? (
        <View style={styles.actions}>
          <LinkButton label={texts.compareOpen(periodName(against))} onPress={() => onOpen(against)} />
          <LinkButton label={texts.compareStop} onPress={() => onAgainst(null)} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  title: { marginTop: space.x4 },
  row: { minHeight: size.touch, justifyContent: 'center', paddingVertical: space.x2, paddingHorizontal: space.x1, borderRadius: radius.sign, gap: 2 },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.x3 },
  name: { width: 116 },
  track: { flex: 1, height: 14, borderRadius: radius.sign, overflow: 'hidden' },
  fill: { height: '100%' },
  value: { minWidth: 60, maxWidth: 120, textAlign: 'right' },
  detail: { flexDirection: 'row', alignItems: 'center', gap: space.x2 },
  shrink: { flexShrink: 1 },
  note: { marginTop: space.x2 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.x4 },
});
