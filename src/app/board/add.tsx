import { router } from 'expo-router';
import { useEffect, useEffectEvent, useState } from 'react';
import type { WidgetType } from '@/models/widget';
import { MAX_WIDGETS, isSameWidget, newWidget, useBoard, useCommutes, useZones } from '@/features/board';
import { ForMembers } from '@/features/board/ForMembers';
import { follows } from '@/features/follows';
import { goBack, openInTabs } from '@/features/navigation';
import { network } from '@/features/network';
import { picked } from '@/features/picker';
import { startZone } from '@/features/zone';
import { strings } from '@/i18n';
import { placeName } from '@/i18n/names';
import { useStore } from '@/lib/store';
import { formatRadius } from '@/lib/time';
import { space } from '@/theme/tokens';
import { LinkButton } from '@/ui/Button';
import { Divided, Divider, ListRow, SectionTitle } from '@/ui/Rows';
import { RouteRow } from '@/features/transit/RouteRow';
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

/** Without this, the page would still hold the last zone opened, and saving would overwrite it. */
function openNewZone() {
  startZone(null);
  openInTabs('/zone');
}

export default function AddWidgetScreen() {
  return (
    <ForMembers>
      <AddWidget />
    </ForMembers>
  );
}

/** Two steps: the kind of block, then what it is about. */
function AddWidget() {
  const [type, setType] = useState<WidgetType | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [isTwice, setIsTwice] = useState(false);
  const board = useBoard();
  const zones = useZones();
  const commutes = useCommutes();
  const followed = useStore(follows, (state) => state.items);
  const byId = useStore(network, (state) => state.byId);
  const answer = useStore(picked, (state) => state);

  const add = async (kind: WidgetType, params: Record<string, string>) => {
    if (!board.widgets || busy) return;
    const added = newWidget(kind, params);
    const known = board.widgets.some((widget) => isSameWidget(widget, added));
    setIsTwice(known);
    if (known) return;
    setBusy(true);
    setError(null);
    try {
      await board.save([...board.widgets, added]);
      goBack('/board');
    } catch (caught) {
      setError(caught);
      setBusy(false);
    }
  };

  // Back from the search: what was chosen there is the answer, not one more row to touch.
  const answered = useEffectEvent(({ route, stop }: { route: { id: string } | null; stop: { id: string } | null }) => {
    if (type && NEEDS[type] === 'route' && route) void add(type, { routeId: route.id });
    if (type && NEEDS[type] === 'stop' && stop) void add(type, { stopId: stop.id });
  });
  useEffect(() => {
    picked.set({ route: null, stop: null, stopTo: null });
    return picked.subscribe(() => answered(picked.get()));
  }, []);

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
        {isTwice ? <Notice text={strings.board.already} /> : null}
      {error ? <ErrorNotice error={error} full={strings.board.full} /> : null}
        {(Object.keys(NEEDS) as WidgetType[]).map((kind) => (
          <Divided key={kind}>
            <ListRow
              title={strings.board.types[kind][0]}
              detail={strings.board.types[kind][1]}
              onPress={() => (NEEDS[kind] ? setType(kind) : void add(kind, {}))}
            />
          </Divided>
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
      {isTwice ? <Notice text={strings.board.already} /> : null}
      {error ? <ErrorNotice error={error} full={strings.board.full} /> : null}
      {need === 'route' ? (
        <>
          {routes.map((route) => (
            <Divided key={route.id}>
              <RouteRow route={route} onPress={() => void add(type, { routeId: route.id })} />
            </Divided>
          ))}
          <ListRow title={routes.length ? strings.board.otherRoute : strings.board.needRoute} onPress={() => router.push({ pathname: '/search', params: { pick: 'route' } })} />
        </>
      ) : null}
      {need === 'stop' ? (
        <>
          {stops.map((stop) => (
            <Divided key={stop.id}>
              <ListRow title={placeName(stop.name)} onPress={() => void add(type, { stopId: stop.id })} />
            </Divided>
          ))}
          <ListRow title={stops.length ? strings.board.otherStop : strings.board.needStop} onPress={() => router.push({ pathname: '/search', params: { pick: 'stop' } })} />
        </>
      ) : null}
      {need === 'zone' ? (
        <>
          {zones.items?.length === 0 ? <Txt color="inkSecondary" style={{ paddingVertical: space.x4 }}>{strings.board.noZone}</Txt> : null}
          {zones.items?.map((zone) => (
            <Divided key={zone.id}>
              <ListRow title={zone.name} detail={strings.zone.spoken(formatRadius(zone.radiusMeters))} onPress={() => void add(type, { zoneId: zone.id })} />
            </Divided>
          ))}
          <ListRow title={strings.board.addZone} onPress={openNewZone} />
        </>
      ) : null}
      {need === 'commute' ? (
        <>
          {commutes.items?.length === 0 ? <Txt color="inkSecondary" style={{ paddingVertical: space.x4 }}>{strings.board.noCommute}</Txt> : null}
          {commutes.items?.map((commute) => (
            <Divided key={commute.id}>
              <ListRow title={commute.name} detail={commute.between.join('–')} onPress={() => void add(type, { commuteId: commute.id })} />
            </Divided>
          ))}
          <ListRow title={strings.board.addCommute} onPress={() => router.push({ pathname: '/board/commute/[id]', params: { id: 'new' } })} />
        </>
      ) : null}
      <Divider />
    </Screen>
  );
}
