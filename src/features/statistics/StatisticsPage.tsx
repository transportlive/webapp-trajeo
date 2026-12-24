import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ApiError } from '@/api/client';
import { api } from '@/api';
import { useResource, useResourceFor } from '@/api/resource';
import { useCarrier } from '@/features/carriers';
import { strings } from '@/i18n';
import { dayName, firstPeriod, unitOf } from '@/lib/statistics';
import type { StatisticsRange } from '@/models/statistics';
import { space } from '@/theme/tokens';
import { Notice, Pending } from '@/ui/States';
import { Meta } from '@/ui/Txt';
import { Comparisons } from './Comparisons';
import { FirstDay } from './FirstDay';
import { CountedCarriers, KeyFigures } from './KeyFigures';
import { PeriodBar } from './PeriodBar';
import { PeriodCharts } from './PeriodCharts';
import { Ranking } from './Ranking';
import { ScopeFilter } from './ScopeFilter';
import { scopeKey, useQuestion } from './question';

const STALE_MS = 600_000;

/** Statistics of the networks, or of one line. */
export function StatisticsPage({ routeId }: { routeId?: string }) {
  const range = useResource('statistics/range', api.statisticsRange, { staleMs: 60_000 });
  const { data, error } = range;
  if (!data) {
    // A server from before these statistics.
    return error instanceof ApiError && error.status === 404 ? <Notice text={strings.statistics.unsupported} /> : <Pending resource={range} />;
  }
  const first = firstPeriod(data);
  return first === null ? <FirstDay range={data} /> : <Statistics range={data} first={first} routeId={routeId} />;
}

function Statistics({ range, first, routeId }: { range: StatisticsRange; first: string; routeId?: string }) {
  const texts = strings.statistics;
  const question = useQuestion();
  const { scope, setPeriod } = question;
  const period = question.period ?? first;
  const [against, setAgainst] = useState<string | null>(null);
  const subject = routeId ? `line/${routeId}` : 'network';
  const keyOf = (id: string) => `statistics/${subject}/${id}/${scopeKey(scope)}`;
  const load = (id: string, signal: AbortSignal) => (routeId ? api.lineStatistics(routeId, id, scope, signal) : api.networkStatistics(id, scope, signal));
  const resource = useResource(keyOf(period), (signal) => load(period, signal), { staleMs: STALE_MS });
  const report = resource.data;
  // Laid over the charts as long as the page compares with it.
  const compared = report && [report.previous, ...report.years].some((item) => item?.period.id === against) && against !== period ? against : null;
  const other = useResourceFor(compared, keyOf, load, { staleMs: STALE_MS });
  const carrier = useCarrier(scope.carrier);
  const open = (id: string) => {
    setAgainst(null);
    setPeriod(id);
  };

  if (routeId && resource.error instanceof ApiError && resource.error.status === 404) return <Notice text={texts.unknownLine} />;
  const figures = report?.figures;
  const silent = carrier && !carrier.capabilities.delays;
  return (
    <View>
      {range.demo ? <Notice text={texts.demo} /> : null}
      <PeriodBar period={period} report={report} units={report?.navigation.units ?? range.latest!} onChange={open} />
      <ScopeFilter scope={scope} onChange={question.setScope} line={Boolean(routeId)} withDays={unitOf(period) === 'month' || unitOf(period) === 'year'} />
      {silent ? (
        <Notice text={texts.carrierWithoutDelays(carrier.name)} />
      ) : !report ? (
        <Pending resource={resource} />
      ) : !figures ? (
        <Notice text={report.period.complete || report.period.until ? texts.nothing : texts.nothingYet} />
      ) : (
        <>
          <KeyFigures figures={figures} />
          {routeId ? null : <CountedCarriers figures={figures} scope={scope} />}
          <Comparisons report={report} against={compared} onAgainst={setAgainst} onOpen={open} />
          <PeriodCharts report={report} other={other.data} />
          {routeId ? null : <Ranking period={period} scope={scope} />}
        </>
      )}
      <Meta style={styles.note}>
        {range.from ? `${texts.since(`${dayName(range.from)} ${range.from.slice(0, 4)}`)} ` : ''}
        {texts.method}
      </Meta>
    </View>
  );
}

const styles = StyleSheet.create({ note: { marginTop: space.x5 } });
