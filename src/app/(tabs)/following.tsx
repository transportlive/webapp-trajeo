import { router } from 'expo-router';
import { SlidersHorizontal, UserRound } from '@/ui/icons';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api';
import { session } from '@/api/session';
import type { Vehicle } from '@/models/vehicle';
import type { Disruption } from '@/models/disruption';
import { loadDisruptions } from '@/features/alerts';
import { WatchedCommutes } from '@/features/commuteAlerts/WatchedCommutes';
import { describeDays, follows, followSync, removeFollow, saveFollow } from '@/features/follows';
import type { Follow } from '@/features/follows';
import { openLine, openStop } from '@/features/navigation';
import { network, useSharedNumber } from '@/features/network';
import { openDeparture } from '@/features/stops/NearbyStops';
import { strings } from '@/i18n';
import { placeName } from '@/i18n/names';
import { colon } from '@/i18n/formats';
import { useServiceNow } from '@/lib/clock';
import { useResource } from '@/api/resource';
import { useStore } from '@/lib/store';
import { delayState } from '@/lib/time';
import { space } from '@/theme/tokens';
import { Button, IconButton, LinkButton } from '@/ui/Button';
import { LineSign } from '@/features/transit/LineSign';
import { Divided, Divider, ListRow, SectionTitle } from '@/ui/Rows';
import { DepartureRow } from '@/features/transit/DepartureRow';
import { MascotNote } from '@/ui/MascotNote';
import { Screen } from '@/ui/Screen';
import { ErrorNotice, Notice } from '@/ui/States';
import { Txt } from '@/ui/Txt';

const UNDO_MS = 6_000;

const edit = (follow: Follow) =>
  router.push({ pathname: '/follow/[kind]/[id]', params: { kind: follow.kind, id: follow.id, name: follow.name } });

/** Null: nobody could say what the operator announces. */
type Known = Disruption | null | undefined;

/** Calm is only said of a line whose alerts, cancellations and delays are all known. */
export function lineState(vehicles: Vehicle[] | undefined, disruption: Known): string {
  if (!vehicles || disruption === undefined) return strings.common.loading;
  const texts = strings.following;
  const late = vehicles.filter((vehicle) => ['late', 'veryLate'].includes(delayState(vehicle.delay))).length;
  const news = [
    disruption?.alerts ? texts.alertsNow(disruption.alerts) : null,
    disruption?.cancelled ? texts.cancelled(disruption.cancelled) : null,
    late ? texts.late(late) : null,
  ].filter(Boolean);
  if (vehicles.length === 0) return [...news, texts.noBus].join(' · ');
  if (news.length) return news.join(' · ');
  const measured = vehicles.every((vehicle) => delayState(vehicle.delay) !== 'unknown');
  if (measured && disruption) return texts.calm;
  return [texts.running(vehicles.length), measured ? null : texts.delayUnknown].filter(Boolean).join(', ');
}

const windowText = ({ notify, unknown }: Follow) =>
  unknown ? strings.following.unknown : strings.following.window(describeDays(notify.days), notify.from, notify.to);

function FollowedLine({ follow, vehicles, disruption, onRemove }: { follow: Follow; vehicles: Vehicle[] | undefined; disruption: Known; onRemove: () => void }) {
  const route = useStore(network, (state) => state.byId.get(follow.id));
  const area = useSharedNumber(route) > 1 ? route?.area : null;
  const own = vehicles?.filter((vehicle) => vehicle.routeId === follow.id);
  return (
    <View style={styles.item}>
      <View style={styles.grow}>
        <ListRow
          lead={<LineSign route={route ?? { shortName: follow.name.split(' · ')[0] || '?', color: null }} />}
          title={placeName(route?.longName ?? follow.name)}
          detail={[area, lineState(own, disruption), windowText(follow)].filter(Boolean).join('\n')}
          onPress={() => openLine(follow.id)}
          chevron={false}
          actions={[
            { name: 'edit', label: strings.following.edit },
            { name: 'remove', label: strings.rule.unfollow },
          ]}
          onAction={({ nativeEvent }) => (nativeEvent.actionName === 'remove' ? onRemove() : edit(follow))}
        />
      </View>
      <IconButton label={`${strings.following.edit}${colon()} ${placeName(route?.longName ?? follow.name)}`} icon={SlidersHorizontal} onPress={() => edit(follow)} />
    </View>
  );
}

function FollowedStop({ follow, now }: { follow: Follow; now: number }) {
  const departures = useResource(`departures/${follow.id}/3`, (signal) => api.departures(follow.id, 3, signal), { staleMs: 15_000, pollMs: 30_000 });
  return (
    <View>
      <View style={styles.item}>
        <View style={styles.grow}>
          <ListRow
            title={placeName(follow.name) || follow.id}
            detail={windowText(follow)}
            onPress={() => openStop(follow.id)}
            chevron={false}
          />
        </View>
        <IconButton label={`${strings.following.edit}${colon()} ${placeName(follow.name)}`} icon={SlidersHorizontal} onPress={() => edit(follow)} />
      </View>
      {departures.data?.items.map((departure) => (
        <DepartureRow key={`${departure.tripId}/${departure.stopId}`} departure={departure} now={now} onPress={openDeparture} />
      ))}
      {departures.data?.items.length === 0 ? <Txt color="inkSecondary">{strings.stop.none}</Txt> : null}
      {departures.error && !departures.data ? <ErrorNotice error={departures.error} onRetry={departures.refresh} /> : null}
    </View>
  );
}

export default function FollowingScreen() {
  const now = useServiceNow();
  const items = useStore(follows, (state) => state.items);
  const signedIn = useStore(session, (state) => state.status === 'signedIn');
  const sync = useStore(followSync, (state) => state.state);
  const [undo, setUndo] = useState<Follow | null>(null);

  const lines = items.filter((item) => item.kind === 'route');
  const stops = items.filter((item) => item.kind === 'stop');
  const ids = useMemo(() => items.filter((item) => item.kind === 'route').map((item) => item.id).sort(), [items]);
  const vehicles = useResource(ids.length ? `followed-vehicles/${ids.join()}` : null, (signal) => api.vehicles(null, ids, signal), {
    staleMs: 15_000,
    pollMs: 30_000,
  });

  const disruptions = useResource(ids.length ? `followed-disruptions/${ids.join()}` : null, (signal) => loadDisruptions(ids, signal), { staleMs: 30_000, pollMs: 60_000 });
  const disruptionOf = (id: string): Known => {
    if (disruptions.data === undefined) return disruptions.error ? null : undefined;
    return disruptions.data?.get(id) ?? null;
  };

  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [undo]);

  return (
    <Screen topInset>
      <View style={styles.header}>
        <Txt token="title" heading style={styles.grow}>
          {strings.following.title}
        </Txt>
        <IconButton label={strings.following.profile} icon={UserRound} onPress={() => router.push('/profile')} />
      </View>
      {undo ? (
        <Notice
          text={strings.following.removed(placeName(undo.name))}
          action={strings.following.undo}
          onAction={() => {
            saveFollow(undo.kind, undo.id, undo.name, undo.notify);
            setUndo(null);
          }}
        />
      ) : null}
      {items.length === 0 ? (
        <View style={styles.empty}>
          <MascotNote>
            <Txt>{strings.following.empty}</Txt>
          </MascotNote>
          <Button label={strings.following.find} kind="primary" onPress={() => router.push('/search')} />
        </View>
      ) : null}
      {lines.length > 0 ? <SectionTitle>{strings.following.lines}</SectionTitle> : null}
      {vehicles.error && !vehicles.data ? <ErrorNotice error={vehicles.error} onRetry={vehicles.refresh} /> : null}
      {lines.map((follow) => (
        <Divided key={follow.id}>
          <FollowedLine
            follow={follow}
            vehicles={vehicles.data?.items}
            disruption={disruptionOf(follow.id)}
            onRemove={() => {
              removeFollow(follow.kind, follow.id);
              setUndo(follow);
            }}
          />
        </Divided>
      ))}
      {stops.length > 0 ? <SectionTitle>{strings.following.stops}</SectionTitle> : null}
      {stops.map((follow) => (
        <Divided key={follow.id}>
          <FollowedStop follow={follow} now={now} />
        </Divided>
      ))}
      {signedIn ? <WatchedCommutes /> : null}
      {/* Offered to those who have an account, never as a lure to the others. */}
      {signedIn ? (
        <>
          <ListRow title={strings.board.open} detail={strings.board.openDetail} onPress={() => router.push('/board')} />
          <Divider />
        </>
      ) : null}
      <SectionTitle>{strings.alerts.title}</SectionTitle>
      <Divider />
      {lines.length > 0 ? (
        <>
          <ListRow title={strings.following.alerts} onPress={() => router.push('/alerts')} />
          <Divider />
        </>
      ) : null}
      <ListRow title={strings.following.allAlerts} onPress={() => router.push({ pathname: '/alerts', params: { scope: 'all' } })} />
      <Divider />
      <Txt token="meta" color={sync === 'failed' || sync === 'full' ? 'danger' : 'inkSecondary'} style={{ marginTop: space.x4 }}>
        {!signedIn ? strings.following.onDevice : sync === 'full' ? strings.following.syncFull : sync === 'failed' ? strings.following.syncFailed : strings.following.synced}
      </Txt>
      {signedIn ? null : <LinkButton label={strings.rule.createAccount} onPress={() => router.push('/account/sign-in')} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center' },
  grow: { flex: 1 },
  item: { flexDirection: 'row', alignItems: 'center' },
  empty: { gap: space.x4, marginVertical: space.x4 },
});
