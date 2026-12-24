import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api';
import { openLine } from '@/features/navigation';
import { useRoute } from '@/features/network';
import { learning, toggleDiscovered, toggleTaken } from '@/features/preferences';
import { strings } from '@/i18n';
import { buildPath, courseOf } from '@/lib/geo';
import { formatHeadsign, formatStopName } from '@/lib/network';
import { useResource } from '@/api/resource';
import { useStore } from '@/lib/store';
import { formatDistance } from '@/lib/time';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { RouteTags } from '@/features/transit/RouteTags';
import { VehicleSign } from '@/features/transit/VehicleSign';
import { CheckRow, SectionTitle } from '@/ui/Rows';
import { Screen } from '@/ui/Screen';
import { Pending } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

/** Reading this page is what "discovers" a line: nobody has to ride it. */
export default function LineCardScreen() {
  const { routeId } = useLocalSearchParams<{ routeId: string }>();
  const cached = useRoute(routeId);
  const { data, error, refresh } = useResource(`route/${routeId}`, (signal) => api.route(routeId, signal), { staleMs: 300_000 });
  const discovered = useStore(learning, (state) => state.discovered.includes(routeId));
  const taken = useStore(learning, (state) => state.taken.includes(routeId));
  const route = data?.route ?? cached;
  if (!route || !data) return <Screen><Pending resource={{ error, refresh }} /></Screen>;

  const main = data.directions[0];
  const localities = [...new Set(main?.stops.flatMap((stop) => formatStopName(stop.name).locality ?? []))];
  const path = main ? buildPath(courseOf(main)) : null;
  return (
    <Screen>
      <View style={styles.header}>
        <VehicleSign large height={48} route={route} />
        <View style={styles.grow}>
          <Txt token="title" heading>
            {route.longName}
          </Txt>
          <RouteTags route={route} />
        </View>
      </View>
      {main && path ? (
        <Txt style={styles.block}>
          {`${strings.vehicle.towards(formatHeadsign(main.headsign ?? ''))} : ${strings.learn.lineStops(main.stops.length)}, ${strings.learn.lineLength(formatDistance(path.cumulative[path.cumulative.length - 1] ?? 0))}.`}
        </Txt>
      ) : null}
      {localities.length ? (
        <>
          <SectionTitle>{strings.learn.lineLocalities}</SectionTitle>
          <Txt>{localities.join(' · ')}</Txt>
        </>
      ) : null}
      <View style={styles.block}>
        <Button
          label={discovered ? strings.learn.isDiscovered : strings.learn.markDiscovered}
          kind="primary"
          selected={discovered ? true : undefined}
          onPress={() => toggleDiscovered(routeId)}
        />
      </View>
      <CheckRow label={strings.learn.taken} checked={taken} onChange={() => toggleTaken(routeId)} />
      <Meta>
        {strings.learn.discoveredNote}
      </Meta>
      <Button label={strings.vehicle.seeLine} onPress={() => openLine(routeId)} style={styles.block} />
      <Button label={strings.statistics.openLine} onPress={() => router.push({ pathname: '/network/statistics/[routeId]', params: { routeId } })} style={styles.block} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', gap: space.x3 },
  grow: { flex: 1 },
  block: { marginTop: space.x4 },
});
