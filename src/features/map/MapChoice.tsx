import { X } from '@/ui/icons';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import type { Stop } from '@/api/types';
import { network } from '@/features/network';
import { mapDriver } from '@/features/mapDriver';
import { useNearestAddress } from '@/features/places';
import { setTripPlace } from '@/features/trip';
import { startZone } from '@/features/zone';
import { NearbyStops } from '@/features/stops/NearbyStops';
import { strings } from '@/i18n';
import type { LatLon } from '@/lib/geo';
import { useServiceNow } from '@/lib/clock';
import { formatAge, formatVehicleDelay } from '@/lib/time';
import { useStore } from '@/lib/store';
import { space } from '@/theme/tokens';
import { Button, ButtonRow, IconButton } from '@/ui/Button';
import { LineSign } from '@/ui/LineSign';
import { Divider, ListRow, SectionTitle } from '@/ui/Rows';
import { PeekArea } from '@/ui/Sheet';
import { Txt } from '@/ui/Txt';

export type Choice = { kind: 'vehicles'; handles: number[] } | { kind: 'point'; point: LatLon & { name?: string } };

/** Several vehicles under the finger, or a point held on the map. */
export function MapChoice({ choice, onClose, onVehicle }: { choice: Choice; onClose: () => void; onVehicle: (handle: number) => void }) {
  const now = useServiceNow();
  const routeAt = useStore(network, (state) => state.at);
  const address = useNearestAddress(choice.kind === 'point' && !choice.point.name ? choice.point : null);
  const title = choice.kind === 'vehicles' ? strings.map.overlap(choice.handles.length) : (choice.point.name ?? strings.map.pointTitle);
  const header = (
    <View style={styles.header}>
      <View style={styles.grow}>
        <Txt token="title" heading>
          {title}
        </Txt>
        {address ? <Txt color="inkSecondary">{address}</Txt> : null}
      </View>
      <IconButton label={strings.common.close} icon={X} onPress={onClose} />
    </View>
  );

  if (choice.kind === 'vehicles') {
    return (
      <View>
        <PeekArea>{header}</PeekArea>
        {choice.handles.map((handle) => {
          const record = mapDriver.positionOf(handle);
          const route = record && routeAt(record.routeIndex);
          if (!record || !route) return null;
          return (
            <View key={handle}>
              <ListRow
                lead={<LineSign route={route} />}
                title={route.longName}
                detail={`${formatVehicleDelay(record.delay)} · ${formatAge(now - record.positionTime)}`}
                onPress={() => onVehicle(handle)}
              />
              <Divider />
            </View>
          );
        })}
      </View>
    );
  }

  const go = (side: 'from' | 'to') => {
    setTripPlace(side, { ...choice.point, name: choice.point.name ?? address ?? strings.trip.point });
    onClose();
    router.navigate('/trip');
  };
  return (
    <View>
      <PeekArea>
        {header}
        <ButtonRow>
          <Button label={strings.map.fromHere} onPress={() => go('from')} />
          <Button label={strings.map.toHere} kind="primary" onPress={() => go('to')} />
        </ButtonRow>
      </PeekArea>
      <View style={styles.gap} />
      <Divider />
      <ListRow
        title={strings.zone.open}
        detail={strings.zone.openDetail}
        onPress={() => {
          startZone(choice.point);
          router.push('/zone');
        }}
      />
      <Divider />
      <SectionTitle>{strings.map.nearby}</SectionTitle>
      <NearbyStops center={choice.point} limit={4} onStop={(stop: Stop) => router.push({ pathname: '/stop/[stopId]', params: { stopId: stop.id } })} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.x2, minHeight: 48, marginBottom: space.x2 },
  grow: { flex: 1 },
  gap: { height: space.x3 },
});
