import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { RouteDelay, ZoneArea, ZoneHistory } from '@/api/types';
import { useRoute } from '@/features/network';
import { openLine } from '@/features/navigation';
import { strings } from '@/i18n';
import { countedText, dayMarks, delayText, hourMarks, HOUR_TICKS, isSmall, coverageText, enough, percent } from '@/lib/stats';
import { formatIsoDay } from '@/lib/time';
import { niceMinutes } from '@/lib/chart';
import { space } from '@/theme/tokens';
import { LinkButton } from '@/ui/Button';
import { Chart } from '@/ui/Chart';
import { LineSign } from '@/ui/LineSign';
import { Divider, ListRow, SectionTitle } from '@/ui/Rows';
import { Notice } from '@/ui/States';
import { Txt } from '@/ui/Txt';

const FIRST_ROUTES = 6;

/** `rounded`: numbers given by steps, as in a zone. */
export function RouteDelayRow({ item, rounded = false }: { item: RouteDelay; rounded?: boolean }) {
  const route = useRoute(item.routeId);
  const { passages, medianDelay, p90Delay, onTimeShare } = item;
  const count = rounded ? strings.stats.aboutPassages(enough(passages)) : strings.stats.passages(passages);
  const detail =
    medianDelay === null
      ? strings.stats.tooFew(count)
      : [
          count,
          strings.stats.medianDelay(delayText(medianDelay)),
          p90Delay !== null && strings.stats.p90Delay(delayText(p90Delay)),
          onTimeShare !== null && (rounded ? strings.stats.aboutOnTime : strings.stats.onTimePercent)(percent(onTimeShare)),
        ]
          .filter(Boolean)
          .join(' · ');
  return (
    <ListRow
      lead={<LineSign route={route ?? { shortName: '?', color: null }} />}
      title={route?.longName ?? item.routeId}
      detail={detail}
      label={[strings.common.line(route?.shortName ?? '?'), route?.longName, detail].filter(Boolean).join(', ')}
      onPress={route ? () => openLine(route.id) : undefined}
    />
  );
}

/** How the number of passages of a zone is written in a chart. */
export const zoneCounts = {
  format: strings.stats.aboutPassages,
  axis: strings.stats.passages,
  few: { text: strings.stats.fewShort, legend: strings.stats.fewLegend },
};

/** The circle and the hours that were counted, and why they are not exactly those asked for. */
export function CountedZone({ zone }: { zone: ZoneArea }) {
  return (
    <Txt token="meta" color="inkSecondary">
      {`${countedText(zone)} ${strings.stats.rounding}`}
    </Txt>
  );
}

/** Figures of a circle over a period. Never lets a hole in the recording pass for an empty road. */
export function ZoneResults({ data }: { data: ZoneHistory }) {
  const [all, setAll] = useState(false);
  const { coverage, routes, zone } = data;
  const passages = enough(data.passages);
  const counted = zone ? <CountedZone zone={zone} /> : null;
  if (coverage.observedShare <= 0) {
    return (
      <View>
        <Notice text={strings.stats.coverageNone} />
        {counted}
      </View>
    );
  }

  const partial = coverage.observedShare < 0.995;
  const hours = hourMarks(data.vehiclesPerHour, !partial);
  const days = dayMarks(data.days, coverage.from, coverage.to, !partial);
  const hasHourlyDelay = data.vehiclesPerHour.some((item) => typeof item.medianDelay === 'number');
  const shown = all ? routes : routes.slice(0, FIRST_ROUTES);

  return (
    <View>
      <Txt token="title">{strings.stats.aboutPassagesTitle(passages)}</Txt>
      <Txt token="meta" color="inkSecondary">
        {coverageText(coverage)}
      </Txt>
      {counted}
      {passages === null ? <Notice text={partial ? `${strings.stats.few} ${strings.stats.fewPartial}` : strings.stats.few} /> : null}
      {passages !== null && isSmall(passages) ? <Notice text={strings.stats.small} /> : null}
      {passages !== null ? (
        <>
          <Chart
            title={strings.stats.perHour}
            kind="bars"
            marks={hours.marks}
            series={[{ name: strings.stats.count, values: hours.pick((item) => enough(item.count), null) }]}
            {...zoneCounts}
            head={strings.stats.hour}
            ticks={HOUR_TICKS}
          />
          <Txt token="meta" color="inkSecondary">
            {`${strings.stats.perHourNote} ${strings.stats.countNote}`}
          </Txt>
          {hasHourlyDelay ? (
            <Chart
              title={strings.stats.delayPerHour}
              kind="lines"
              marks={hours.marks}
              series={[{ name: strings.stats.median, values: hours.pick((item) => item.medianDelay ?? null, null) }]}
              format={delayText}
              head={strings.stats.hour}
              ticks={HOUR_TICKS}
              scale={niceMinutes}
            />
          ) : null}
          {days.marks.length > 1 ? (
            <Chart
              title={strings.stats.perDay}
              kind="bars"
              marks={days.marks}
              series={[{ name: strings.stats.count, values: days.pick((item) => enough(item.passages), null) }]}
              {...zoneCounts}
              head={strings.stats.day}
              ticks={days.ticks.map(formatIsoDay)}
            />
          ) : null}
          <SectionTitle>{strings.zone.routes}</SectionTitle>
          {shown.map((item) => (
            <View key={item.routeId}>
              <RouteDelayRow item={item} rounded />
              <Divider />
            </View>
          ))}
          {routes.length > shown.length ? <LinkButton label={strings.common.more} onPress={() => setAll(true)} /> : null}
          <Txt token="meta" color="inkSecondary" style={styles.note}>
            {`${strings.zone.routesNote} ${strings.stats.method}`}
          </Txt>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ note: { marginTop: space.x3 } });
