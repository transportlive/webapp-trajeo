import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { strings } from '@/i18n';
import { formatNumber } from '@/i18n/formats';
import type { ChartMark } from '@/lib/chart';
import { niceMax, niceMinutes, shareFloor } from '@/lib/chart';
import { formatCount, formatShare, partsOf, periodShortName, valuesOf } from '@/lib/statistics';
import type { Measure } from '@/lib/statistics';
import { hourTicks, delayText } from '@/lib/stats';
import type { HourFigures, StatisticsReport, TripFigures } from '@/models/statistics';
import { space } from '@/theme/tokens';
import { Chart } from '@/ui/Chart';
import type { ChartSeries } from '@/ui/Chart';
import { SectionTitle } from '@/ui/Rows';
import { Segmented } from '@/ui/Segmented';
import { Meta } from '@/ui/Txt';

const MEASURES: Measure[] = ['onTime', 'delay', 'cancelled', 'trips'];
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

const looks: Record<Measure, { format: (value: number) => string; axis?: (value: number) => string; scale?: (max: number) => number; floor?: (min: number) => number }> = {
  onTime: { format: formatShare, scale: () => 1, floor: shareFloor },
  delay: { format: delayText, scale: niceMinutes },
  cancelled: { format: formatShare },
  trips: { format: formatCount, axis: formatNumber, scale: (max) => niceMax(max) },
};

function MeasureChart({ measure, detail, head, marks, ticks, own, other, names }: {
  measure: Measure;
  detail: string;
  head: string;
  marks: ChartMark[];
  ticks: string[];
  own: (TripFigures | null | undefined)[];
  /** The same marks in the period laid over this one. */
  other: (TripFigures | null | undefined)[] | null;
  names: [string, string];
}) {
  const texts = strings.statistics;
  const counts = measure === 'trips' || measure === 'cancelled';
  const main = valuesOf(own, measure);
  const series: [ChartSeries] | [ChartSeries, ChartSeries] = other
    ? [{ name: names[0], values: main }, { name: names[1], values: valuesOf(other, measure) }]
    : measure === 'delay'
      ? [{ name: texts.median, values: main }, { name: texts.p90Series, values: own.map((item) => item?.p90Delay ?? null) }]
      : [{ name: texts.measureTitles[measure], values: main }];
  // Bars show one period only.
  const kind = counts && !other ? 'bars' : 'lines';
  return (
    <Chart
      title={texts.chart(other && measure === 'delay' ? texts.median : texts.measureTitles[measure], detail)}
      kind={kind}
      marks={marks}
      series={series}
      head={head}
      ticks={ticks}
      few={{ text: counts ? texts.few : texts.unknown, legend: texts.fewLegend }}
      {...looks[measure]}
    />
  );
}

function hourly(items: HourFigures[]): (HourFigures | undefined)[] {
  const byHour = new Map(items.map((item) => [item.hour, item]));
  return HOURS.map((hour) => byHour.get(hour));
}

/** The period from day to day or month to month, then along the day. `other` is laid over it as a dashed line. */
export function PeriodCharts({ report, other }: { report: StatisticsReport; other: StatisticsReport | undefined }) {
  const [measure, setMeasure] = useState<Measure>('onTime');
  const texts = strings.statistics;
  const { unit, id } = report.period;
  const parts = partsOf(report.parts, report.period);
  const names: [string, string] = [periodShortName(id), other ? periodShortName(other.period.id) : ''];
  const hours = report.hours && hourly(report.hours);
  const shared = { measure, names };
  // The line files only keep how many trips were on time in each hour.
  const measures = MEASURES;
  const hasHours = hours !== null && (!report.line || measure === 'onTime' || measure === 'trips');
  return (
    <View>
      <SectionTitle>{unit === 'day' ? texts.byHour : texts.evolution[unit]}</SectionTitle>
      <Segmented label={texts.measure} value={measure} onChange={setMeasure} options={measures.map((value) => ({ value, label: texts.measures[value] }))} />
      {parts.marks.length > 1 ? (
        // One chart per question: what was read in the last one means nothing here.
        <MeasureChart
          key={`${id}/${measure}`}
          {...shared}
          detail={texts.evolution[unit]}
          head={unit === 'year' ? texts.units.month : texts.units.day}
          marks={parts.marks}
          ticks={parts.ticks}
          own={parts.figures}
          other={other ? parts.marks.map((_, index) => other.parts[index]?.figures) : null}
        />
      ) : null}
      {hasHours ? (
        <>
          <MeasureChart
            key={`hours/${id}/${measure}`}
            {...shared}
            detail={texts.byHour}
            head={texts.hour}
            marks={HOURS.map((hour) => ({ label: `${hour} h` }))}
            ticks={hourTicks()}
            own={hours}
            other={other?.hours ? hourly(other.hours) : null}
          />
          <Meta>{texts.byHourNote}</Meta>
        </>
      ) : null}
      {report.line && hours === null ? <Meta style={styles.note}>{texts.lineHours}</Meta> : null}
    </View>
  );
}

const styles = StyleSheet.create({ note: { marginTop: space.x3 } });
