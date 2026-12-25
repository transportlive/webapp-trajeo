import { StyleSheet, View } from 'react-native';
import { carrierNames, useCarriers } from '@/features/carriers';
import { strings } from '@/i18n';
import { colon } from '@/i18n/formats';
import { formatCount, formatShare, observedText } from '@/lib/statistics';
import { delayText } from '@/lib/stats';
import type { PeriodFigures, StatisticsScope } from '@/models/statistics';
import { fonts, space } from '@/theme/tokens';
import { Divided, ListRow } from '@/ui/Rows';
import { Notice } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

/** Which carriers the figures are about, and which ones cannot be: they publish no delay. */
export function CountedCarriers({ figures, scope }: { figures: PeriodFigures; scope: StatisticsScope }) {
  const silent = useCarriers().filter(({ capabilities, kinds, available }) => available && !capabilities.delays && (!scope.kind || kinds.includes(scope.kind)));
  if (scope.carrier || figures.carriers.length === 0) return null;
  const names = silent.map(({ shortName }) => shortName).join(', ');
  return <Meta style={styles.note}>{[strings.statistics.counted(carrierNames(figures.carriers)), names ? strings.statistics.noDelays(names, silent.length > 1) : ''].filter(Boolean).join(' ')}</Meta>;
}

/** The answer in one number, then what is behind it. */
export function KeyFigures({ figures }: { figures: PeriodFigures }) {
  const texts = strings.statistics;
  const delay = (value: number | null) => (value === null ? texts.unknown : delayText(value));
  const cancelled = formatCount(figures.cancelled);
  const rows = [
    [texts.median, delay(figures.medianDelay)],
    [texts.p90, delay(figures.p90Delay)],
    [texts.trips, formatCount(figures.trips)],
    [texts.cancelled, figures.cancelledShare === null ? cancelled : texts.cancelledText(cancelled, formatShare(figures.cancelledShare))],
  ];
  return (
    <View>
      {figures.onTimeShare === null ? (
        <Notice text={texts.tooFew} />
      ) : (
        <View accessible style={styles.headline}>
          <Txt style={styles.huge}>{formatShare(figures.onTimeShare)}</Txt>
          <Txt token="heading" style={styles.beside}>
            {texts.onTime}
          </Txt>
        </View>
      )}
      <Meta>{observedText(figures)}</Meta>
      <View style={styles.rows}>
        {rows.map(([label, value]) => (
          <Divided key={label}>
            <ListRow title={label} label={`${label}${colon()} ${value}`} trail={<Txt style={styles.value}>{value}</Txt>} />
          </Divided>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  headline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: space.x3 },
  huge: { fontFamily: fonts.condensedHeavy, fontSize: 88, lineHeight: 88 },
  beside: { flexShrink: 1 },
  rows: { marginTop: space.x3 },
  note: { marginTop: space.x3 },
  value: { flexShrink: 1, textAlign: 'right' },
});
