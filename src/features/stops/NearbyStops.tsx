import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api/endpoints';
import type { Departure, Stop } from '@/api/types';
import { openLine, openVehicle } from '@/features/navigation';
import { strings } from '@/i18n';
import { useServiceNow } from '@/lib/clock';
import type { LatLon } from '@/lib/geo';
import { bboxAround, bearingDegrees, coarseBbox, distanceMeters } from '@/lib/geo';
import { formatStopName } from '@/lib/network';
import { useResource } from '@/lib/resource';
import { formatDistance } from '@/lib/time';
import { space } from '@/theme/tokens';
import { DepartureRow, Divider, ListRow } from '@/ui/Rows';
import { ErrorNotice, Notice, Skeleton } from '@/ui/States';
import { Txt } from '@/ui/Txt';

const RADIUS_METERS = 800;

export const openDeparture = (departure: Departure) =>
  departure.vehicleHandle !== null && departure.live ? openVehicle(departure.vehicleHandle) : openLine(departure.routeId);

export function placeText(from: LatLon, to: LatLon): string {
  const direction = strings.compass[Math.round(bearingDegrees(from, to) / 45) % 8];
  return strings.stop.distance(formatDistance(distanceMeters(from.lat, from.lon, to.lat, to.lon)), direction);
}

/** Stations around a point, nearest first. */
export function useNearbyStops(center: LatLon | null, limit: number) {
  // On a coarse grid: a small move does not start a new request, and the server never gets the exact point.
  const area = center ? coarseBbox(bboxAround(center, RADIUS_METERS)) : null;
  const stops = useResource(area ? `nearby/${area.join()}` : null, (signal) => api.stops(area!, 'station', signal), { staleMs: 600_000 });
  const items =
    center && stops.data
      ? stops.data.items
          .map((stop) => ({ stop, distance: distanceMeters(center.lat, center.lon, stop.lat, stop.lon) }))
          .filter(({ distance }) => distance <= RADIUS_METERS)
          .sort((a, b) => a.distance - b.distance)
          .slice(0, limit)
          .map(({ stop }) => stop)
      : undefined;
  return { ...stops, items };
}

const StopBlock = memo(function StopBlock({ stop, center, rows, now, onStop }: {
  stop: Stop;
  center: LatLon;
  rows: number;
  now: number;
  onStop: (stop: Stop) => void;
}) {
  const departures = useResource(`departures/${stop.id}/${rows}`, (signal) => api.departures(stop.id, rows, signal), {
    staleMs: 15_000,
    pollMs: 30_000,
  });
  const { stop: name, locality } = formatStopName(stop.name);
  return (
    <View>
      <ListRow title={name} detail={[locality, placeText(center, stop)].filter(Boolean).join(' · ')} onPress={() => onStop(stop)} />
      {departures.data?.items.map((departure) => (
        <View key={`${departure.tripId}/${departure.stopId}`} style={styles.inset}>
          <DepartureRow departure={departure} now={now} onPress={openDeparture} />
        </View>
      ))}
      {departures.data?.items.length === 0 ? (
        <Txt token="meta" color="inkSecondary" style={styles.inset}>
          {strings.list.noDeparture}
        </Txt>
      ) : null}
      <Divider />
    </View>
  );
});

/** Stops around a point with their next departures. */
export function NearbyStops({ center, limit, rows = 2, onStop }: { center: LatLon; limit: number; rows?: number; onStop: (stop: Stop) => void }) {
  const now = useServiceNow();
  const { items, error, refresh } = useNearbyStops(center, limit);
  if (!items) return error ? <ErrorNotice error={error} onRetry={refresh} /> : <Skeleton />;
  if (items.length === 0) return <Notice text={strings.list.noStops} />;
  return (
    <View>
      {items.map((stop) => (
        <StopBlock key={stop.id} stop={stop} center={center} rows={rows} now={now} onStop={onStop} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ inset: { paddingLeft: space.x2 } });
