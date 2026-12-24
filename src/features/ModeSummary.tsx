import { StyleSheet, View } from 'react-native';
import type { PlanLeg } from '@/models/itinerary';
import { network } from '@/features/network';
import { strings } from '@/i18n';
import { kindOfRoute } from '@/lib/network';
import { useStore } from '@/lib/store';
import { formatDuration } from '@/lib/time';
import { space } from '@/theme/tokens';
import { CarrierBadge } from '@/features/transit/CarrierBadge';
import { LineSign } from '@/features/transit/LineSign';
import { Txt } from '@/ui/Txt';
import { VehiclePicture } from '@/ui/VehiclePicture';

/** The trip in one line: on foot, then whose vehicle and which line, in travel order. The carrier is written when it changes. */
export function ModeSummary({ legs }: { legs: PlanLeg[] }) {
  const routes = useStore(network, (state) => state.byId);
  const rides = legs.filter((leg) => leg.mode !== 'walk');
  return (
    <View style={styles.legs}>
      {legs.map((leg, index) => {
        const route = routes.get(leg.routeId ?? '');
        const before = rides[rides.indexOf(leg) - 1];
        return (
          <View key={index} style={styles.leg}>
            {index > 0 ? <Txt color="inkSecondary">›</Txt> : null}
            {leg.mode === 'walk' ? (
              <Txt token="meta">{strings.trip.walk(formatDuration(leg.arrival - leg.departure))}</Txt>
            ) : (
              <>
                {before && before.carrierId === leg.carrierId ? null : <CarrierBadge carrierId={leg.carrierId} />}
                <VehiclePicture kind={leg.mode ?? kindOfRoute(route)} height={28} />
                <LineSign route={route ?? { shortName: '?', color: null }} />
              </>
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  legs: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.x2 },
  leg: { flexDirection: 'row', alignItems: 'center', gap: space.x2 },
});
