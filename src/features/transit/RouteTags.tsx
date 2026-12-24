import { StyleSheet, View } from 'react-native';
import type { Route } from '@/models/route';
import { kindName, kindOfRoute } from '@/lib/network';
import { space } from '@/theme/tokens';
import { CarrierBadge } from '@/features/transit/CarrierBadge';
import { Meta } from '@/ui/Txt';

/** Whose line it is, what runs on it, and where: under the name of a line. */
export function RouteTags({ route, extra }: { route: Pick<Route, 'carrierId' | 'kind' | 'type' | 'area'>; extra?: string | null }) {
  return (
    <View style={styles.row}>
      <CarrierBadge carrierId={route.carrierId} />
      <Meta>{[kindName(kindOfRoute(route)), route.area, extra].filter(Boolean).join(' · ')}</Meta>
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.x2 } });
