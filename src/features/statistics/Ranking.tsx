import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { api } from '@/api';
import { useResource } from '@/api/resource';
import { useStore } from '@/lib/store';
import { network } from '@/features/network';
import { RouteRow } from '@/features/transit/RouteRow';
import { strings } from '@/i18n';
import { formatShare } from '@/lib/statistics';
import { delayText } from '@/lib/stats';
import type { LineRanking, RankingOrder, StatisticsScope } from '@/models/statistics';
import type { Route } from '@/models/route';
import { space } from '@/theme/tokens';
import { Divided, SectionTitle } from '@/ui/Rows';
import { Segmented } from '@/ui/Segmented';
import { Notice, Pending } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';
import { scopeKey } from './question';

const ORDERS: RankingOrder[] = ['late', 'punctual', 'cancelled'];

/** A line that has left the timetable still has its name here. */
const asRoute = (item: LineRanking['items'][number]): Route => ({
  index: -1,
  id: item.routeId,
  carrierId: item.carrierId,
  shortName: item.shortName,
  longName: item.longName,
  color: null,
  textColor: null,
  type: 3,
  kind: item.kind,
});

function detailOf(item: LineRanking['items'][number], order: RankingOrder): string {
  const texts = strings.statistics;
  const trips = texts.rowTrips(item.trips ?? 0);
  if (order === 'cancelled') return item.cancelledShare === null ? trips : texts.rowCancelled(formatShare(item.cancelledShare), trips);
  return [item.onTimeShare === null ? trips : texts.rowDetail(formatShare(item.onTimeShare), trips), item.medianDelay === null ? null : strings.stats.medianDelay(delayText(item.medianDelay))]
    .filter(Boolean)
    .join(', ');
}

/** Lines in the order of a figure. Those with few trips stay out: chance would rank them. */
export function Ranking({ period, scope }: { period: string; scope: StatisticsScope }) {
  const [order, setOrder] = useState<RankingOrder>('late');
  const texts = strings.statistics;
  const byId = useStore(network, (state) => state.byId);
  const resource = useResource(`statistics/lines/${period}/${scopeKey(scope)}/${order}`, (signal) => api.lineRanking(period, scope, order, signal), { staleMs: 600_000 });
  const { data } = resource;
  // Fewer than five cancelled trips is not a rank.
  const items = data?.items.filter((item) => order !== 'cancelled' || item.cancelledShare !== null) ?? [];
  return (
    <View>
      <SectionTitle>{texts.ranking}</SectionTitle>
      <Segmented label={texts.order} value={order} onChange={setOrder} options={ORDERS.map((value) => ({ value, label: texts.orders[value] }))} />
      <Pending resource={resource} />
      {data && data.ranked === 0 ? <Notice text={texts.rankingEmpty(data.minimumTrips)} /> : null}
      {items.map((item) => (
        <Divided key={item.routeId}>
          <RouteRow
            route={byId.get(item.routeId) ?? asRoute(item)}
            detail={detailOf(item, order)}
            onPress={() => router.push({ pathname: '/network/statistics/[routeId]', params: { routeId: item.routeId, period } })}
          />
        </Divided>
      ))}
      {data && data.ranked > 0 ? (
        <Meta style={styles.note}>
          {texts.rankingNote(data.ranked, data.minimumTrips)}
          {data.tooSmall > 0 ? texts.tooSmall(data.tooSmall) : ''}
        </Meta>
      ) : null}
      {items.length === 0 && data && data.ranked > 0 ? <Txt>{texts.few}</Txt> : null}
    </View>
  );
}

const styles = StyleSheet.create({ note: { marginTop: space.x3 } });
