import { StyleSheet, View } from 'react-native';
import type { Route } from '@/api/types';
import { kindOfRoute } from '@/lib/network';
import { space } from '@/theme/tokens';
import { LineSign } from './LineSign';
import { VehiclePicture } from './VehiclePicture';

/** Head of a vehicle or line page: the picture, then the sign, as on the close map. */
export function VehicleLead({ route }: { route: Route | undefined | null }) {
  return (
    <View style={styles.lead}>
      {route ? <VehiclePicture kind={kindOfRoute(route)} height={48} /> : null}
      <LineSign large route={route ?? { shortName: '?', color: null }} />
    </View>
  );
}

const styles = StyleSheet.create({ lead: { alignItems: 'center', gap: space.x1 } });
