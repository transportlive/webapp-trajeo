import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Route } from '@/api/types';
import { useIsSharedNumber } from '@/features/network';
import { zoneOf } from '@/lib/network';
import { strings } from '@/i18n';
import { getSignColors } from '@/theme/signColors';
import { radius, space } from '@/theme/tokens';
import { useScheme } from '@/theme/useTheme';
import { Txt } from './Txt';

/** The line sign: the same object as on the map, in the lists and in the headers. */
export const LineSign = memo(function LineSign({ route, large }: { route: Pick<Route, 'shortName' | 'color'>; large?: boolean }) {
  const scheme = useScheme();
  const sign = getSignColors(route.color, scheme);
  return (
    <View
      accessibilityLabel={strings.common.line(route.shortName)}
      style={[
        styles.sign,
        large && styles.large,
        { backgroundColor: sign.body, borderColor: sign.outline ?? sign.body, borderWidth: sign.outline ? 1.5 : 0 },
      ]}
    >
      <Txt token={large ? 'signXL' : 'signM'} style={{ color: sign.text }}>
        {route.shortName}
      </Txt>
    </View>
  );
});

export const vehicleKind = (type: number | undefined) =>
  type === 0 ? strings.vehicleKind.tram : type === 1 ? strings.vehicleKind.metro : strings.vehicleKind.bus;

/** Zone and kind, shown when the number alone is ambiguous. */
export function useRouteContext(route: Route): string {
  const shared = useIsSharedNumber(route.shortName);
  return [route.type !== 3 && vehicleKind(route.type), shared && zoneOf(route.id)].filter(Boolean).join(' · ');
}

const styles = StyleSheet.create({
  sign: {
    minHeight: 28,
    minWidth: 38,
    paddingHorizontal: 7,
    borderRadius: radius.sign,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  large: { minHeight: 56, minWidth: 64, paddingHorizontal: space.x3 },
});
