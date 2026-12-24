import { FlashList } from '@shopify/flash-list';
import { Stack } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { api } from '@/api/endpoints';
import type { Route, Vehicle } from '@/api/types';
import { WALLONIA_BBOX } from '@/config';
import { userLocation } from '@/features/location';
import { openLine, openStop, openVehicle } from '@/features/navigation';
import { network } from '@/features/network';
import { preferences } from '@/features/preferences';
import { NearbyStops, placeText } from '@/features/stops/NearbyStops';
import { strings } from '@/i18n';
import { useServiceNow } from '@/lib/clock';
import type { Bbox } from '@/lib/geo';
import { bboxAround, distanceMeters } from '@/lib/geo';
import { formatHeadsign, kindOfRoute } from '@/lib/network';
import { useResource } from '@/lib/resource';
import { useStore } from '@/lib/store';
import { formatAge, formatVehicleDelay } from '@/lib/time';
import { space } from '@/theme/tokens';
import { LinkButton } from '@/ui/Button';
import { LineSign } from '@/ui/LineSign';
import { VehiclePicture } from '@/ui/VehiclePicture';
import { Divider, ListRow, RouteRow } from '@/ui/Rows';
import { Screen } from '@/ui/Screen';
import { Segmented } from '@/ui/Segmented';
import { ErrorNotice, Notice, Skeleton } from '@/ui/States';
import { Txt } from '@/ui/Txt';

type Tab = 'stops' | 'vehicles' | 'lines';
const WALLONIA_CENTER = { lat: 50.46, lon: 4.86 };

/** The same information as the map, for those who do not use one. */
export default function ListScreen() {
  const [tab, setTab] = useState<Tab>('stops');
  const now = useServiceNow(15_000);
  const position = useStore(userLocation, (state) => state.position);
  const routes = useStore(network, (state) => state.byId);
  // Read once: the list must not move under the finger.
  const [origin] = useState(() => {
    const view = preferences.get().lastView;
    return { center: position ?? view?.center ?? WALLONIA_CENTER, zoom: view?.zoom ?? 8 };
  });
  const { center } = origin;
  const area = useMemo<Bbox>(
    () => (position || origin.zoom >= 11 ? bboxAround(center, 6_000) : origin.zoom >= 9 ? bboxAround(center, 25_000) : WALLONIA_BBOX),
    [center, origin.zoom, position],
  );
  const vehicles = useResource(`list-vehicles/${area.map((value) => value.toFixed(3)).join()}`, (signal) => api.vehicles(area, null, signal), {
    staleMs: 15_000,
  });

  const sorted = useMemo(
    () =>
      vehicles.data &&
      [...vehicles.data.items].sort(
        (a, b) => distanceMeters(center.lat, center.lon, a.lat, a.lon) - distanceMeters(center.lat, center.lon, b.lat, b.lon),
      ),
    [vehicles.data, center],
  );
  const lines = useMemo(() => {
    const counts = new Map<string, number>();
    for (const vehicle of sorted ?? []) if (vehicle.routeId) counts.set(vehicle.routeId, (counts.get(vehicle.routeId) ?? 0) + 1);
    return [...counts]
      .flatMap(([id, count]) => {
        const route = routes.get(id);
        return route ? [{ route, count }] : [];
      })
      .sort((a, b) => a.route.shortName.localeCompare(b.route.shortName, 'fr', { numeric: true }));
  }, [sorted, routes]);

  const renderVehicle = useCallback(
    ({ item }: { item: Vehicle }) => {
      const route = routes.get(item.routeId ?? '');
      return (
        <ListRow
          lead={
            <View style={styles.lead}>
              <VehiclePicture kind={kindOfRoute(route)} height={28} />
              <LineSign route={route ?? { shortName: '?', color: null }} />
            </View>
          }
          title={strings.vehicle.towards(formatHeadsign(item.headsign ?? route?.longName ?? ''))}
          detail={`${formatVehicleDelay(item.delay)} · ${placeText(center, item)} · ${formatAge(now - item.positionTime)}`}
          onPress={() => openVehicle(item.handle)}
        />
      );
    },
    [routes, center, now],
  );
  const openRoute = useCallback((route: Route) => openLine(route.id), []);

  return (
    <Screen scroll={false}>
      <Stack.Screen options={{ title: position ? strings.list.title : strings.list.titleMap }} />
      <Segmented
        label={strings.map.list}
        value={tab}
        onChange={setTab}
        options={(['stops', 'vehicles', 'lines'] as const).map((value) => ({ value, label: strings.list.segments[value] }))}
      />
      {tab === 'stops' ? (
        <ScrollView style={styles.fill}>
          <NearbyStops center={center} limit={12} rows={3} onStop={(stop) => openStop(stop.id)} />
        </ScrollView>
      ) : (
        <>
          <View style={styles.refresh}>
            <Txt token="meta" color="inkSecondary" style={styles.fill}>
              {strings.list.order}
            </Txt>
            <LinkButton label={strings.common.refresh} onPress={vehicles.refresh} />
          </View>
          {vehicles.error && !vehicles.data ? <ErrorNotice error={vehicles.error} onRetry={vehicles.refresh} /> : null}
          {!sorted && !vehicles.error ? <Skeleton lines={8} /> : null}
          {sorted?.length === 0 ? <Notice text={strings.list.noVehicles} /> : null}
          <View style={styles.fill}>
            {tab === 'vehicles' ? (
              <FlashList data={sorted ?? []} renderItem={renderVehicle} keyExtractor={(item) => String(item.handle)} ItemSeparatorComponent={Divider} />
            ) : (
              <FlashList
                data={lines}
                renderItem={({ item }) => <RouteRow route={item.route} detail={strings.line.live(item.count)} onPress={openRoute} />}
                keyExtractor={(item) => item.route.id}
                ItemSeparatorComponent={Divider}
              />
            )}
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  lead: { alignItems: 'center', gap: 2 },
  refresh: { flexDirection: 'row', alignItems: 'center', gap: space.x3 },
});
