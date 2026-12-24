import { StyleSheet, View } from 'react-native';
import type { Route } from '@/models/route';
import { kindOfRoute } from '@/lib/network';
import { space } from '@/theme/tokens';
import { LineSign } from '@/features/transit/LineSign';
import { VehiclePicture } from '@/ui/VehiclePicture';

/** The picture of the vehicle with the sign of its line, as on the close map. */
export function VehicleSign({ route, height = 28, large, inline }: {
  route: Route | undefined | null;
  height?: number;
  large?: boolean;
  /** Side by side, in a line of text. */
  inline?: boolean;
}) {
  return (
    <View style={inline ? styles.inline : [styles.stacked, height > 28 && styles.spaced]}>
      {route || !large ? <VehiclePicture kind={kindOfRoute(route ?? undefined)} height={height} /> : null}
      <LineSign large={large} route={route ?? { shortName: '?', color: null }} />
    </View>
  );
}

const styles = StyleSheet.create({
  stacked: { alignItems: 'center', gap: 2 },
  spaced: { gap: space.x1 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: space.x2 },
});
