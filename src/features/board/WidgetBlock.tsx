import { StyleSheet, View } from 'react-native';
import { api } from '@/api';
import type { DashboardPeriod, Widget, WidgetData, WidgetResult } from '@/models/widget';
import type { ZoneArea } from '@/models/zone';
import { useCommutes, useZones } from '@/features/board';
import { carrierNames, useCarrier } from '@/features/carriers';
import { useRoute } from '@/features/network';
import { CountedZone, RouteDelayRow, zoneCounts } from '@/features/ZoneResults';
import { strings } from '@/i18n';
import { niceMinutes } from '@/lib/chart';
import { localDate } from '@/lib/brussels';
import { formatStopName } from '@/lib/network';
import { useResource } from '@/lib/resource';
import { HOUR_TICKS, coverageText, delayText, enough, hourMarks, isSmall, percent, shareMarks } from '@/lib/stats';
import { formatIsoDay, formatMonth, formatRadius } from '@/lib/time';
import { space } from '@/theme/tokens';
import { Chart } from '@/ui/Chart';
import { LineSign } from '@/ui/LineSign';
import { Divided } from '@/ui/Rows';
import { Notice, Skeleton } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

const share = (value: number) => `${percent(value)} %`;
const wholeShare = () => 1;

/** What a block is about, in words: a line, a stop, a saved zone or commute. */
export function useWidgetSubject({ params }: Widget, counted?: ZoneArea): string | null {
  const route = useRoute(params.routeId);
  const stop = useResource(params.stopId ? `stop/${params.stopId}` : null, (signal) => api.stop(params.stopId, signal), { staleMs: 3_600_000 });
  const zones = useZones();
  const commutes = useCommutes();
  if (params.routeId) return route ? `${strings.common.line(route.shortName)}, ${route.longName}` : params.routeId;
  if (params.stopId) {
    if (!stop.data) return null;
    const { stop: name, locality } = formatStopName(stop.data.stop.name);
    return [name, locality].filter(Boolean).join(', ');
  }
  if (params.zoneId) {
    const zone = zones.items?.find((item) => item.id === params.zoneId);
    return zone ? `${zone.name}, ${formatRadius((counted ?? zone).radiusMeters)}` : null;
  }
  if (params.commuteId) return commutes.items?.find((item) => item.id === params.commuteId)?.name ?? null;
  return null;
}

/** Short name of the carrier of the line or stop of a block. */
function useWidgetCarrier({ params }: Widget): string | undefined {
  const route = useRoute(params.routeId);
  const stop = useResource(params.stopId ? `stop/${params.stopId}` : null, (signal) => api.stop(params.stopId, signal), { staleMs: 3_600_000 });
  return useCarrier(route?.carrierId ?? stop.data?.stop.carrierId)?.shortName;
}

/** One figure in large type and what it means. */
function Figure({ value, detail }: { value: string; detail?: string | null }) {
  return (
    <View>
      <Txt token="title">{value}</Txt>
      {detail ? <Txt color="inkSecondary">{detail}</Txt> : null}
    </View>
  );
}

function emptyText({ type }: Widget, result: WidgetResult): string {
  if (!result.coverage && (type === 'zoneActivity' || type === 'commute')) return strings.board.gone;
  if (type === 'crowdingByHour') return strings.board.missing.reports(result.sample);
  if (type === 'disruptions' && result.sample === 0) return strings.board.missing.disruptions;
  if (result.coverage && result.coverage.observedShare <= 0) return strings.stats.coverageNone;
  if (type === 'zoneActivity') return strings.stats.few;
  return strings.board.missing.routePunctuality(result.sample);
}

function Body({ result, complete }: { result: WidgetResult; complete: boolean }) {
  const { type, coverage } = result;
  switch (type) {
    case 'routePunctuality': {
      const data = result.data as WidgetData['routePunctuality'];
      const days = shareMarks(data.days ?? [], coverage?.from ?? 0, coverage?.to ?? 0, complete);
      return (
        <>
          <Figure
            value={data.onTimeShare === null ? strings.stats.tooFewShort : strings.board.lineShare(percent(data.onTimeShare))}
            detail={data.networkOnTimeShare === null ? null : strings.board.networkShare(percent(data.networkOnTimeShare))}
          />
          <Chart
            title={days.weekly ? strings.board.perWeekShare : strings.board.perDayShare}
            kind="lines"
            marks={days.marks}
            series={[
              { name: strings.board.thisLine, values: days.pick((item) => item.onTimeShare, null) },
              { name: strings.board.network, values: days.pick((item) => item.networkOnTimeShare, null) },
            ]}
            format={share}
            head={days.weekly ? strings.stats.week : strings.stats.day}
            ticks={days.ticks.map(days.weekly ? formatMonth : formatIsoDay)}
            scale={wholeShare}
          />
        </>
      );
    }
    case 'routeByHour': {
      const data = result.data as WidgetData['routeByHour'];
      const hours = hourMarks(data.hours ?? [], complete);
      return (
        <Chart
          title={strings.board.byHour}
          kind="lines"
          marks={hours.marks}
          series={[
            { name: strings.board.medianShort, values: hours.pick((item) => item.medianDelay, null) },
            { name: strings.board.p90Short, values: hours.pick((item) => item.p90Delay, null) },
          ]}
          format={delayText}
          head={strings.stats.hour}
          ticks={HOUR_TICKS}
          scale={niceMinutes}
        />
      );
    }
    case 'stopReliability': {
      const data = result.data as WidgetData['stopReliability'];
      return (
        <>
          <Figure
            value={data.onTimeShare === null ? strings.stats.tooFewShort : strings.board.lineShare(percent(data.onTimeShare))}
            detail={[
              data.medianDelay !== null && strings.stats.medianDelay(delayText(data.medianDelay)),
              data.p90Delay !== null && strings.stats.p90Delay(delayText(data.p90Delay)),
            ]
              .filter(Boolean)
              .join(' · ')}
          />
          {(data.routes ?? []).slice(0, 5).map((item) => (
            <Divided key={item.routeId}>
              <RouteDelayRow item={item} />
            </Divided>
          ))}
        </>
      );
    }
    case 'commute': {
      const data = result.data as WidgetData['commute'];
      return (
        <>
          {data.departureFor90 ? (
            <Figure value={strings.board.leaveAt(data.departureFor90)} detail={data.arriveBy ? strings.board.leaveNote(data.arriveBy) : null} />
          ) : (
            <Notice text={strings.board.leaveUnknown} />
          )}
          {data.departureFor90 && data.departureSample ? <DepartureBasis data={data} /> : null}
          {data.usualDelay === null ? null : <Txt>{strings.board.usual(delayText(data.usualDelay))}</Txt>}
          {data.cancelledShare === null ? null : (
            <Txt>{strings.board.cancelledShare((data.cancelledShare * 100).toLocaleString('fr-BE', { maximumFractionDigits: 1 }))}</Txt>
          )}
        </>
      );
    }
    case 'zoneActivity': {
      const data = result.data as WidgetData['zoneActivity'];
      const hours = hourMarks(data.hours ?? [], complete);
      return (
        <>
          <Figure value={strings.stats.aboutPassagesTitle(enough(data.passages))} detail={data.medianDelay === null ? null : strings.stats.medianDelay(delayText(data.medianDelay))} />
          <Chart
            title={strings.stats.perHour}
            kind="bars"
            marks={hours.marks}
            series={[{ name: strings.stats.count, values: hours.pick((item) => enough(item.count), null) }]}
            {...zoneCounts}
            head={strings.stats.hour}
            ticks={HOUR_TICKS}
          />
          <Meta>
            {[strings.stats.countNote, data.carriers?.length ? strings.carriers.countedOnly(carrierNames(data.carriers)) : null].filter(Boolean).join(' ')}
          </Meta>
          {data.zone ? <CountedZone zone={data.zone} /> : null}
        </>
      );
    }
    case 'crowdingByHour': {
      const data = result.data as WidgetData['crowdingByHour'];
      // An hour without a report is an hour nobody wrote about, not a hole in the recording.
      const hours = hourMarks(data.hours ?? [], true);
      const full = (data.hours ?? []).reduce((sum, item) => sum + item.full, 0);
      return (
        <>
          <Figure value={strings.board.crowdingFull(full, result.sample)} />
          <Chart
            title={strings.board.reportsPerHour}
            kind="bars"
            marks={hours.marks}
            series={[{ name: strings.stats.reportsName, values: hours.pick((item) => item.reports, 0) }]}
            format={strings.stats.reports}
            head={strings.stats.hour}
            ticks={HOUR_TICKS}
          />
        </>
      );
    }
    case 'disruptions': {
      const data = result.data as WidgetData['disruptions'];
      return (
        <>
          <Figure value={strings.board.cancelled(data.cancelled)} detail={strings.board.alerts(data.alerts)} />
          {(data.routes ?? []).map((item) => (
            <DisruptionRow key={item.routeId} {...item} />
          ))}
        </>
      );
    }
    case 'contributions': {
      const data = result.data as WidgetData['contributions'];
      return (
        <>
          <Figure value={strings.progress.points(data.points)} detail={`${strings.board.ownReports(data.reports)}, ${strings.board.ownConfirmed(data.confirmed)}`} />
          <Txt color="inkSecondary">{strings.board.ownConfirmations(data.confirmations)}</Txt>
        </>
      );
    }
    default:
      return null;
  }
}

/** What the advice rests on: the line, the days counted, and the timetable that was read. */
function DepartureBasis({ data }: { data: WidgetData['commute'] }) {
  const route = useRoute(data.departureRouteId);
  const sample = data.departureSample ?? 0;
  const inTime = Math.round((data.departureOnTimeShare ?? 0) * sample);
  return (
    <View style={styles.row}>
      {route ? <LineSign route={route} /> : null}
      <View style={styles.grow}>
        <Txt>{strings.board.leaveBasis(inTime, sample)}</Txt>
        {data.departureDate ? (
          <Meta>
            {strings.board.leaveDate(formatIsoDay(data.departureDate))}
          </Meta>
        ) : null}
      </View>
    </View>
  );
}

function DisruptionRow({ routeId, cancelled, alerts }: { routeId: string; cancelled: number; alerts: number }) {
  const route = useRoute(routeId);
  return (
    <View style={styles.row}>
      <LineSign route={route ?? { shortName: '?', color: null }} />
      <Txt style={styles.grow}>{`${strings.board.cancelled(cancelled)}, ${strings.board.alerts(alerts)}`}</Txt>
    </View>
  );
}

/** A block of the dashboard: what it is about, how much it rests on, and the figures or the reason there are none. */
export function WidgetBlock({ widget, result, period, loading }: { widget: Widget; result?: WidgetResult; period: DashboardPeriod; loading: boolean }) {
  const zone = widget.type === 'zoneActivity' ? (result?.data as WidgetData['zoneActivity'] | null | undefined)?.zone : undefined;
  const subject = useWidgetSubject(widget, zone);
  const carrier = useWidgetCarrier(widget);
  const [title] = strings.board.types[widget.type] ?? [widget.type];
  const coverage = result?.coverage ?? null;
  // A zone says its own number of passages, right below.
  const counted = widget.type === 'crowdingByHour' ? strings.stats.reports : widget.type === 'zoneActivity' ? () => null : strings.stats.passages;
  const complete = coverage !== null && coverage.observedShare >= 0.995;
  // A commute is judged on the last 30 days, whatever the period.
  const measured = widget.type === 'commute' ? '30d' : period;
  // Counted one by one, not estimated: no sample to speak of.
  const exact = widget.type === 'contributions';
  return (
    <View style={styles.block}>
      <Txt token="heading" heading>
        {title}
      </Txt>
      {subject ? <Txt>{subject}</Txt> : null}
      {result && !exact && result.available !== false ? (
        <Meta style={styles.basis}>
          {[measured === '12m' && coverage ? strings.board.since(formatMonth(localDate(coverage.from))) : strings.board.periods[measured], counted(result.sample), coverage && coverage.observedShare > 0 && coverageText(coverage)].filter(Boolean).join(' · ')}
        </Meta>
      ) : null}
      {result ? (
        result.available === false ? (
          <Notice text={carrier ? strings.board.unavailable(carrier) : strings.board.unavailableAny} />
        ) : result.data === null || result.data === undefined ? (
          <Notice text={emptyText(widget, result)} />
        ) : (
          <>
            {!exact && isSmall(result.sample) ? <Notice text={strings.stats.small} /> : null}
            <Body result={result} complete={complete} />
          </>
        )
      ) : loading ? (
        <Skeleton lines={2} />
      ) : (
        <Notice text={strings.board.noData} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { paddingVertical: space.x4, gap: space.x1 },
  basis: { marginBottom: space.x2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.x3, paddingVertical: space.x2 },
  grow: { flex: 1 },
});
