import { placeName } from '@/i18n/names';
import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api';
import { useResource } from '@/api/resource';
import { useRoute } from '@/features/network';
import { StatisticsPage } from '@/features/statistics/StatisticsPage';
import { RouteTags } from '@/features/transit/RouteTags';
import { VehicleSign } from '@/features/transit/VehicleSign';
import { space } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { Txt } from '@/ui/Txt';

/** The same page for one line. */
export default function LineStatisticsScreen() {
  const { routeId } = useLocalSearchParams<{ routeId: string }>();
  const known = useRoute(routeId);
  const { data } = useResource(known ? null : `route/${routeId}`, (signal) => api.route(routeId, signal), { staleMs: 300_000 });
  const route = known ?? data?.route;
  return (
    <Screen>
      {route ? (
        <View style={styles.header}>
          <VehicleSign large height={48} route={route} />
          <View style={styles.grow}>
            <Txt token="title" heading>
              {placeName(route.longName)}
            </Txt>
            <RouteTags route={route} />
          </View>
        </View>
      ) : null}
      <StatisticsPage routeId={routeId} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', gap: space.x3, marginBottom: space.x4 },
  grow: { flex: 1 },
});
