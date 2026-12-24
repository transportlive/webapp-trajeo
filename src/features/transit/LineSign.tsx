import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Route } from '@/models/route';
import { useSharedNumber } from '@/features/network';
import { kindName, kindOfRoute } from '@/lib/network';
import { strings } from '@/i18n';
import { getSignColors } from '@/theme/signColors';
import { radius, space } from '@/theme/tokens';
import { useScheme } from '@/theme/useTheme';
import { Txt } from '@/ui/Txt';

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

/** What the number alone does not say: the kind, and the area when the carrier has several lines of that number. */
export function useRouteContext(route: Route): string {
  const shared = useSharedNumber(route) > 1;
  const kind = kindOfRoute(route);
  return [kind !== 'bus' && kindName(kind), shared && route.area].filter(Boolean).join(' · ');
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
