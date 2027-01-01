import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { strings } from '@/i18n';
import { colon } from '@/i18n/formats';
import type { ChartMark } from '@/lib/chart';
import { barPath, hatchPath, niceMax, segments } from '@/lib/chart';
import { space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { LinkButton } from './Button';
import { Meta, Txt } from './Txt';

const HEIGHT = 128;
const MAX_BAR = 24;
const SWATCH = 16;
const DOT = 2.5;

export interface ChartSeries {
  name: string;
  /** Null: recorded, but too few passages to say anything. In bars, a point that is no quantity. */
  values: (number | null)[];
}

/**
 * Bars for counts, lines for measures. One axis and one ink; a second series is a dashed line that
 * serves as a reference. Every value can be read by touch, pointer, arrows, or in the table.
 */
export function Chart({ title, kind, marks, series, format, axis = format, few, head, ticks, scale = niceMax, floor }: {
  title: string;
  kind: 'bars' | 'lines';
  marks: ChartMark[];
  series: [ChartSeries] | [ChartSeries, ChartSeries];
  format: (value: number) => string;
  /** Value of the top line, when `format` says more than a scale needs. */
  axis?: (value: number) => string;
  /** Words for a null value, and what its mark means. */
  few?: { text: string; legend: string };
  /** Title of the first column of the table. */
  head: string;
  /** Under the first, middle and last mark. */
  ticks: string[];
  scale?: (max: number) => number;
  /** Bottom of the scale from the lowest value, for lines only: a bar is read from zero. */
  floor?: (min: number) => number;
}) {
  const palette = usePalette();
  const [width, setWidth] = useState(0);
  const [touched, setPicked] = useState<number | null>(null);
  // The marks may have changed since: another period has fewer of them.
  const picked = touched !== null && touched < marks.length ? touched : null;
  const [table, setTable] = useState(false);

  const known = series.flatMap(({ values }) => values.filter((value): value is number => value !== null));
  const top = scale(Math.max(0, ...known));
  /** Only points for "too few": there is no scale to draw. */
  const scaled = known.some((value) => value !== 0);
  const lifted = kind === 'lines' && floor !== undefined && scaled;
  const bottom = lifted ? floor(Math.min(...known)) : Math.min(0, ...known);
  const base = Math.max(0, bottom);
  const slot = width / Math.max(1, marks.length);
  const center = (index: number) => (index + 0.5) * slot;
  const y = (value: number) => 1 + ((top - value) / (top - bottom)) * (HEIGHT - 2);
  const barWidth = Math.max(2, Math.min(MAX_BAR, slot - 2));
  const missing = marks.some((mark) => mark.missing);
  // A null value has no bar nor point to draw as incomplete.
  const partial = marks.some((mark, index) => mark.partial !== undefined && series[0].values[index] !== null);
  const tooFew = kind === 'bars' && few !== undefined && marks.some((mark, index) => !mark.missing && series[0].values[index] === null);

  const valueText = (index: number, line: ChartSeries) => {
    if (marks[index].missing) return strings.stats.notRecorded;
    const value = line.values[index];
    return value === null ? (few?.text ?? strings.stats.tooFewShort) : format(value);
  };
  const partText = ({ partial: share }: ChartMark) => (share === undefined ? '' : strings.stats.partShare(share));
  const reading = (index: number) => {
    const mark = marks[index];
    const values = mark.missing || series.length === 1 ? valueText(index, series[0]) : series.map((line) => `${line.name} ${valueText(index, line)}`).join(', ');
    return [`${mark.label}${colon()} ${values}`, partText(mark)].filter(Boolean).join(', ');
  };
  const pickAt = (x: number) => setPicked(Math.max(0, Math.min(marks.length - 1, Math.floor(x / slot))));
  const move = (delta: number) => setPicked(Math.max(0, Math.min(marks.length - 1, picked === null ? (delta > 0 ? 0 : marks.length - 1) : picked + delta)));

  const web = {
    tabIndex: 0,
    onKeyDown: (event: { key: string; preventDefault: () => void }) => {
      const delta = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key];
      if (!delta) return;
      event.preventDefault();
      move(delta);
    },
    onPointerMove: (event: { nativeEvent: { pointerType?: string; offsetX?: number } }) => {
      if (event.nativeEvent.pointerType === 'mouse' && event.nativeEvent.offsetX !== undefined) pickAt(event.nativeEvent.offsetX);
    },
    onPointerLeave: () => setPicked(null),
  };

  return (
    <View style={styles.chart}>
      <Txt token="bodyStrong">{title}</Txt>
      {series.length === 2 ? (
        <View style={styles.legend}>
          {series.map((line, index) => (
            <View key={line.name} style={styles.key}>
              <Svg width={22} height={8}>
                <Line x1={0} x2={22} y1={4} y2={4} stroke={index ? palette.inkSecondary : palette.ink} strokeWidth={index ? 1.5 : 2} strokeDasharray={index ? '4 3' : undefined} />
              </Svg>
              <Meta>
                {line.name}
              </Meta>
            </View>
          ))}
        </View>
      ) : null}
      <Txt token="meta" color={picked === null ? 'inkSecondary' : 'ink'} style={styles.reading}>
        {picked === null ? strings.stats.readHint : reading(picked)}
      </Txt>
      <Txt token="label" color="inkSecondary">
        {scaled ? axis(top) : ' '}
      </Txt>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={title}
        aria-valuetext={picked === null ? strings.stats.chartHint : reading(picked)}
        aria-valuemin={0}
        aria-valuemax={Math.max(0, marks.length - 1)}
        aria-valuenow={picked ?? 0}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) => move(nativeEvent.actionName === 'increment' ? 1 : -1)}
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onResponderGrant={({ nativeEvent }) => pickAt(nativeEvent.locationX)}
        onResponderMove={({ nativeEvent }) => pickAt(nativeEvent.locationX)}
        style={styles.plot}
        {...(web as object)}
      >
        <View pointerEvents="none">
          <Svg width={width} height={HEIGHT}>
            {marks.map((mark, index) =>
              mark.missing ? (
                <Path key={index} d={hatchPath(index * slot, slot, HEIGHT)} stroke={palette.lineControl} strokeWidth={1} fill="none" />
              ) : null,
            )}
            {(scaled ? [top, (top + base) / 2] : []).map((value) => (
              <Line key={value} x1={0} x2={width} y1={y(value)} y2={y(value)} stroke={palette.lineSubtle} strokeWidth={1} />
            ))}
            {picked === null ? null : <Line x1={center(picked)} x2={center(picked)} y1={0} y2={HEIGHT} stroke={palette.lineControl} strokeWidth={1} />}
            {kind === 'bars'
              ? series[0].values.map((value, index) =>
                  marks[index].missing ? null : value === null ? (
                    few ? <Circle key={index} cx={center(index)} cy={y(0) - 6} r={DOT} fill={index === picked ? palette.accent : palette.inkSecondary} /> : null
                  ) : (
                    <Path
                      key={index}
                      d={barPath(center(index) - barWidth / 2, y(0), y(value), barWidth)}
                      fill={marks[index].partial !== undefined ? palette.base : index === picked ? palette.accent : palette.ink}
                      stroke={marks[index].partial === undefined ? undefined : index === picked ? palette.accent : palette.ink}
                      strokeWidth={marks[index].partial === undefined ? 0 : 1.5}
                    />
                  ),
                )
              : [...series].reverse().map((line) => {
                  const main = line === series[0];
                  const color = main ? palette.ink : palette.inkSecondary;
                  const at = (index: number) => `${center(index)} ${y(line.values[index]!)}`;
                  return segments(line.values).map((run) =>
                    run.length > 1 ? (
                      <Path
                        key={`${line.name}${run[0]}`}
                        d={`M${run.map(at).join('L')}`}
                        stroke={color}
                        strokeWidth={main ? 2 : 1.5}
                        strokeDasharray={main ? undefined : '4 3'}
                        strokeLinejoin="round"
                        fill="none"
                      />
                    ) : (
                      <Circle key={`${line.name}${run[0]}`} cx={center(run[0])} cy={y(line.values[run[0]]!)} r={main ? 3 : 2} fill={color} />
                    ),
                  );
                })}
            {kind === 'lines'
              ? marks.map((mark, index) =>
                  mark.partial === undefined || series[0].values[index] === null ? null : (
                    <Circle
                      key={index}
                      cx={center(index)}
                      cy={y(series[0].values[index])}
                      r={Math.min(3.5, Math.max(2, slot / 2 - 1))}
                      fill={palette.base}
                      stroke={palette.ink}
                      strokeWidth={1.5}
                    />
                  ),
                )
              : null}
            {kind === 'lines' && picked !== null && !marks[picked].missing
              ? series.map((line, index) =>
                  line.values[picked] === null ? null : (
                    <Circle
                      key={line.name}
                      cx={center(picked)}
                      cy={y(line.values[picked]!)}
                      r={5}
                      fill={index ? palette.inkSecondary : palette.accent}
                      stroke={palette.base}
                      strokeWidth={2}
                    />
                  ),
                )
              : null}
            <Line x1={0} x2={width} y1={y(base)} y2={y(base)} stroke={palette.lineControl} strokeWidth={1} />
          </Svg>
        </View>
      </View>
      {lifted ? (
        <Txt token="label" color="inkSecondary">
          {axis(bottom)}
        </Txt>
      ) : null}
      <View style={styles.ticks}>
        {ticks.map((tick, index) => (
          <Txt key={index} token="label" color="inkSecondary">
            {tick}
          </Txt>
        ))}
      </View>
      {missing ? (
        <View style={styles.key}>
          <Svg width={SWATCH} height={SWATCH} style={styles.fixed}>
            <Path d={hatchPath(0, SWATCH, SWATCH, 5)} stroke={palette.lineControl} strokeWidth={1} fill="none" />
            <Rect x={0.5} y={0.5} width={SWATCH - 1} height={SWATCH - 1} stroke={palette.lineControl} strokeWidth={1} fill="none" />
          </Svg>
          <Meta style={styles.shrink}>
            {strings.stats.missingLegend}
          </Meta>
        </View>
      ) : null}
      {tooFew ? (
        <View style={styles.key}>
          <Svg width={SWATCH} height={SWATCH} style={styles.fixed}>
            <Circle cx={SWATCH / 2} cy={SWATCH / 2} r={DOT} fill={palette.inkSecondary} />
          </Svg>
          <Meta style={styles.shrink}>
            {few.legend}
          </Meta>
        </View>
      ) : null}
      {partial ? (
        <View style={styles.key}>
          <Svg width={SWATCH} height={SWATCH} style={styles.fixed}>
            {kind === 'bars' ? (
              <Path d={barPath(4, SWATCH - 1, 1, 8)} fill={palette.base} stroke={palette.ink} strokeWidth={1.5} />
            ) : (
              <Circle cx={SWATCH / 2} cy={SWATCH / 2} r={3.5} fill={palette.base} stroke={palette.ink} strokeWidth={1.5} />
            )}
          </Svg>
          <Meta style={styles.shrink}>
            {kind === 'bars' ? strings.stats.partialBars : strings.stats.partialPoints}
          </Meta>
        </View>
      ) : null}
      <LinkButton label={table ? strings.stats.hideTable : strings.stats.showTable} hint={title} onPress={() => setTable(!table)} />
      {table ? (
        <View role="table" accessibilityLabel={title}>
          <Row cells={[head, ...series.map((line) => line.name)]} header />
          {marks.map((mark, index) => (
            <Row key={mark.label} cells={[[mark.label, partText(mark)].filter(Boolean).join(', '), ...series.map((line) => valueText(index, line))]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Row({ cells, header }: { cells: string[]; header?: boolean }) {
  const palette = usePalette();
  return (
    <View role="row" style={[styles.row, { borderBottomColor: palette.lineSubtle }]}>
      {cells.map((cell, index) => (
        <View key={index} role={header ? 'columnheader' : 'cell'} style={index ? styles.cell : styles.first}>
          <Txt token={header ? 'label' : 'meta'} color={header ? 'inkSecondary' : 'ink'} style={index ? styles.number : null}>
            {cell}
          </Txt>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { marginTop: space.x4 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.x4, marginTop: space.x1 },
  key: { flexDirection: 'row', alignItems: 'center', gap: space.x2 },
  shrink: { flexShrink: 1 },
  fixed: { flexShrink: 0 },
  reading: { minHeight: 22, marginVertical: space.x1 },
  plot: { minHeight: HEIGHT },
  ticks: { flexDirection: 'row', justifyContent: 'space-between', gap: space.x2, marginVertical: space.x1 },
  row: { flexDirection: 'row', gap: space.x3, paddingVertical: space.x2, borderBottomWidth: StyleSheet.hairlineWidth },
  first: { flex: 3 },
  cell: { flex: 2 },
  number: { textAlign: 'right' },
});
