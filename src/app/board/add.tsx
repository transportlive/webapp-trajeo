import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import type { WidgetType } from '@/api/types';
import { MAX_WIDGETS, newWidget, useBoard, useCommutes, useZones } from '@/features/board';
import { follows } from '@/features/follows';
import { goBack } from '@/features/navigation';
import { network } from '@/features/network';
import { picked } from '@/features/picker';
import { strings } from '@/i18n';
import { formatStopName } from '@/lib/network';
import { useStore } from '@/lib/store';
import { formatRadius } from '@/lib/time';
import { space } from '@/theme/tokens';
import { LinkButton } from '@/ui/Button';
import { Divider, ListRow, RouteRow, SectionTitle } from '@/ui/Rows';
import { Screen } from '@/ui/Screen';
import { ErrorNotice, Notice } from '@/ui/States';
import { Txt } from '@/ui/Txt';

type Need = 'route' | 'stop' | 'zone' | 'commute' | null;
const NEEDS: Record<WidgetType, Need> = {
  routePunctuality: 'route',
  routeByHour: 'route',
  stopReliability: 'stop',
  commute: 'commute',
  zoneActivity: 'zone',
  crowdingByHour: 'route',
  disruptions: null,
  contributions: null,
};

/** Two steps: the kind of block, then what it is about. */
export default function AddWidgetScreen() {
  const [type, setType] = useState<WidgetType | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const board = useBoard();
  const zones = useZones();
  const commutes = useCommutes();
  const followed = useStore(follows, (state) => state.items);
  const byId = useStore(network, (state) => state.byId);
  const answer = useStore(picked, (state) => state);
  useEffect(() => picked.set({ route: null, stop: null, stopTo: null }), []);

  const add = async (kind: WidgetType, params: Record<string, string>) => {
    if (!board.widgets || busy) return;
    setBusy(true);
    setError(null);
    try {
      await board.save([...board.widgets, newWidget(kind, params)]);
      goBack('/board');
    } catch (caught) {
      setError(caught);
      setBusy(false);
    }
  };

  if (board.widgets && board.widgets.length >= MAX_WIDGETS) {
    return (
      <Screen>
        <Notice text={strings.board.full} />
      </Screen>
    );
  }
  if (type === null) {
    return (
      <Screen>
        {error ? <ErrorNotice error={error} /> : null}
        {(Object.keys(NEEDS) as WidgetType[]).map((kind) => (
          <View key={kind}>
            <ListRow
              title={strings.board.types[kind][0]}
              detail={strings.board.types[kind][1]}
              onPress={() => (NEEDS[kind] ? setType(kind) : void add(kind, {}))}
            />
            <Divider />
          </View>
        ))}
      </Screen>
    );
  }

  const need = NEEDS[type];
  const routes = [...new Set([...(answer.route ? [answer.route.id] : []), ...followed.filter((item) => item.kind === 'route').map((item) => item.id)])].flatMap(
    (id) => byId.get(id) ?? [],
  );
  const stops = [...(answer.stop ? [answer.stop] : []), ...followed.filter((item) => item.kind === 'stop' && item.id !== answer.stop?.id)];
  return (
    <Screen>
      <SectionTitle action={<LinkButton label={strings.common.back} onPress={() => setType(null)} />}>{strings.board.types[type][0]}</SectionTitle>
      <Divider />
      {error ? <ErrorNotice error={error} /> : null}
      {need === 'route' ? (
        <>
          {routes.map((route) => (
            <View key={route.id}>
              <RouteRow route={route} onPress={() => void add(type, { routeId: route.id })} />
              <Divider />
            </View>
          ))}
          <ListRow title={routes.length ? strings.board.otherRoute : strings.board.needRoute} onPress={() => router.push({ pathname: '/search', params: { pick: 'route' } })} />
        </>
      ) : null}
      {need === 'stop' ? (
        <>
          {stops.map((stop) => {
            const { stop: name, locality } = formatStopName(stop.name);
            return (
              <View key={stop.id}>
                <ListRow title={name} detail={locality} onPress={() => void add(type, { stopId: stop.id })} />
                <Divider />
              </View>
            );
          })}
          <ListRow title={stops.length ? strings.board.otherStop : strings.board.needStop} onPress={() => router.push({ pathname: '/search', params: { pick: 'stop' } })} />
        </>
      ) : null}
      {need === 'zone' ? (
        <>
          {zones.items?.length === 0 ? <Txt color="inkSecondary" style={{ paddingVertical: space.x4 }}>{strings.board.noZone}</Txt> : null}
          {zones.items?.map((zone) => (
            <View key={zone.id}>
              <ListRow title={zone.name} detail={strings.zone.spoken(formatRadius(zone.radiusMeters))} onPress={() => void add(type, { zoneId: zone.id })} />
              <Divider />
            </View>
          ))}
          <ListRow title={strings.board.addZone} onPress={() => router.dismissTo('/zone')} />
        </>
      ) : null}
      {need === 'commute' ? (
        <>
          {commutes.items?.length === 0 ? <Txt color="inkSecondary" style={{ paddingVertical: space.x4 }}>{strings.board.noCommute}</Txt> : null}
          {commutes.items?.map((commute) => (
            <View key={commute.id}>
              <ListRow title={commute.name} detail={commute.between.join('–')} onPress={() => void add(type, { commuteId: commute.id })} />
              <Divider />
            </View>
          ))}
          <ListRow title={strings.board.addCommute} onPress={() => router.push({ pathname: '/board/commute/[id]', params: { id: 'new' } })} />
        </>
      ) : null}
      <Divider />
    </Screen>
  );
}
