import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api/endpoints';
import { openLine } from '@/features/navigation';
import { useRoute } from '@/features/network';
import { learning, toggleDiscovered, toggleTaken } from '@/features/preferences';
import { strings } from '@/i18n';
import { buildPath, decodePolyline } from '@/lib/geo';
import { formatHeadsign, formatStopName, zoneOf } from '@/lib/network';
import { useResource } from '@/lib/resource';
import { useStore } from '@/lib/store';
import { formatDistance } from '@/lib/time';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { vehicleKind } from '@/ui/LineSign';
import { VehicleLead } from '@/ui/VehicleLead';
import { CheckRow, SectionTitle } from '@/ui/Rows';
import { Screen } from '@/ui/Screen';
import { ErrorNotice, Skeleton } from '@/ui/States';
import { Txt } from '@/ui/Txt';

/** Reading this page is what "discovers" a line: nobody has to ride it. */
export default function LineCardScreen() {
  const { routeId } = useLocalSearchParams<{ routeId: string }>();
  const cached = useRoute(routeId);
  const { data, error, refresh } = useResource(`route/${routeId}`, (signal) => api.route(routeId, signal), { staleMs: 300_000 });
  const discovered = useStore(learning, (state) => state.discovered.includes(routeId));
  const taken = useStore(learning, (state) => state.taken.includes(routeId));
  const route = data?.route ?? cached;
  if (!route || !data) return <Screen>{error ? <ErrorNotice error={error} onRetry={refresh} /> : <Skeleton />}</Screen>;

  const main = data.directions[0];
  const localities = [...new Set(main?.stops.flatMap((stop) => formatStopName(stop.name).locality ?? []))];
  const path = main ? buildPath(decodePolyline(main.shape)) : null;
  return (
    <Screen>
      <View style={styles.header}>
        <VehicleLead route={route} />
        <View style={styles.grow}>
          <Txt token="title" heading>
            {route.longName}
          </Txt>
          <Txt token="meta" color="inkSecondary">
            {[vehicleKind(route.type), zoneOf(route.id)].filter(Boolean).join(' · ')}
          </Txt>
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
      <Txt token="meta" color="inkSecondary">
        {strings.learn.discoveredNote}
      </Txt>
      <Button label={strings.vehicle.seeLine} onPress={() => openLine(routeId)} style={styles.block} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', gap: space.x3 },
  grow: { flex: 1 },
  block: { marginTop: space.x4 },
});
