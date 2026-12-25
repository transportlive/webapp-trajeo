import { FlashList } from '@shopify/flash-list';
import { Stack } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { api } from '@/api';
import type { Route } from '@/models/route';
import type { Vehicle } from '@/models/vehicle';
import { carriers, useMapFilter } from '@/features/carriers';
import { mapBounds } from '@/features/config';
import { userLocation } from '@/features/location';
import { openLine, openStop, openVehicle } from '@/features/navigation';
import { network } from '@/features/network';
import { preferences } from '@/features/preferences';
import { NearbyStops, placeText } from '@/features/stops/NearbyStops';
import { strings } from '@/i18n';
import { placeName } from '@/i18n/names';
import { compareNumbers } from '@/i18n/formats';
import { useServiceNow } from '@/lib/clock';
import type { Bbox } from '@/lib/geo';
import { bboxAround, distanceMeters } from '@/lib/geo';
import { NO_FILTER, isFiltered } from '@/lib/networkFilter';
import { useResource } from '@/api/resource';
import { useStore } from '@/lib/store';
import { formatAge, formatVehicleDelay } from '@/lib/time';
import { space } from '@/theme/tokens';
import { CarrierBadge } from '@/features/transit/CarrierBadge';
import { LinkButton } from '@/ui/Button';
import { VehicleSign } from '@/features/transit/VehicleSign';
import { Divider, ListRow } from '@/ui/Rows';
import { RouteRow } from '@/features/transit/RouteRow';
import { Screen } from '@/ui/Screen';
import { Segmented } from '@/ui/Segmented';
import { Notice, Pending } from '@/ui/States';
import { Meta } from '@/ui/Txt';

type Tab = 'stops' | 'vehicles' | 'lines';

function networkCenter() {
  const [west, south, east, north] = mapBounds();
  return { lat: (south + north) / 2, lon: (west + east) / 2 };
}

/** The same information as the map, for those who do not use one. */
export default function ListScreen() {
  const [tab, setTab] = useState<Tab>('stops');
  const now = useServiceNow(15_000);
  const position = useStore(userLocation, (state) => state.position);
  const routes = useStore(network, (state) => state.byId);
  // Read once: the list must not move under the finger.
  const [origin] = useState(() => {
    const view = preferences.get().lastView;
    return { center: position ?? view?.center ?? networkCenter(), zoom: view?.zoom ?? 8 };
  });
  const { center } = origin;
  const filter = useMapFilter();
  const area = useMemo<Bbox>(
    () => (position || origin.zoom >= 11 ? bboxAround(center, 6_000) : origin.zoom >= 9 ? bboxAround(center, 25_000) : mapBounds()),
    [center, origin.zoom, position],
  );
  const vehicles = useResource(`list-vehicles/${area.map((value) => value.toFixed(3)).join()}/${filter.carriers.join()}/${filter.kinds.join()}`, (signal) => api.vehicles(area, null, signal, filter), {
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
      .sort((a, b) => compareNumbers(a.route.shortName, b.route.shortName));
  }, [sorted, routes]);

  const renderVehicle = useCallback(
    ({ item }: { item: Vehicle }) => {
      const route = routes.get(item.routeId ?? '');
      const carrier = carriers.get().byId.get(item.carrierId ?? '');
      const detail = [formatVehicleDelay(item.delay), placeText(center, item), item.estimated ? strings.vehicle.estimatedShort : formatAge(now - item.positionTime)].join(' · ');
      return (
        <ListRow
          lead={<VehicleSign route={route} />}
          title={strings.vehicle.towards(placeName(item.headsign ?? route?.longName ?? ''))}
          tags={carrier ? <CarrierBadge carrierId={carrier.id} /> : null}
          detail={detail}
          label={[strings.common.line(route?.shortName ?? '?'), carrier && strings.carriers.spoken(carrier.name), strings.vehicle.towards(placeName(item.headsign ?? route?.longName ?? '')), detail].filter(Boolean).join(', ')}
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
            <Meta style={styles.fill}>
              {strings.list.order}
            </Meta>
            <LinkButton label={strings.common.refresh} onPress={vehicles.refresh} />
          </View>
          {isFiltered(filter) ? <Notice text={strings.carriers.hidden} action={strings.carriers.filterReset} onAction={() => preferences.set({ mapFilter: NO_FILTER })} /> : null}
          <Pending resource={vehicles} lines={8} />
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
  refresh: { flexDirection: 'row', alignItems: 'center', gap: space.x3 },
});
