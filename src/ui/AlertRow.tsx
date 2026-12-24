import { TriangleAlert } from '@/ui/icons';
import { router } from 'expo-router';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Alert } from '@/api/types';
import { network } from '@/features/network';
import { strings } from '@/i18n';
import { useStore } from '@/lib/store';
import { formatDate } from '@/lib/time';
import { size, space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { LineSign } from './LineSign';
import { Pressy } from './Pressy';
import { Txt } from './Txt';

/** The feed uses far-away dates for "no end". */
const FAR_FUTURE = 4_000_000_000;
const MAX_SIGNS = 3;

export function alertPeriod(alert: Alert): string {
  const period = alert.periods[0];
  const end = period?.end && period.end < FAR_FUTURE ? formatDate(period.end) : null;
  return strings.alerts.period(period?.start ? formatDate(period.start) : null, end);
}

export const AlertRow = memo(function AlertRow({ alert, showLines = true }: { alert: Alert; showLines?: boolean }) {
  const palette = usePalette();
  const byId = useStore(network, (state) => state.byId);
  const routes = alert.routeIds.flatMap((id) => byId.get(id) ?? []);
  const names = [...new Map(routes.map((route) => [route.shortName, route])).values()];
  return (
    <Pressy
      onPress={() => router.push({ pathname: '/alerts/[id]', params: { id: alert.id } })}
      accessibilityLabel={[alert.header, names.slice(0, MAX_SIGNS).map((route) => strings.common.line(route.shortName)).join(', '), alertPeriod(alert)]
        .filter(Boolean)
        .join('. ')}
      style={styles.row}
    >
      <TriangleAlert size={size.icon} strokeWidth={1.75} color={palette.late} style={styles.icon} />
      <View style={styles.text}>
        <Txt token="bodyStrong">{alert.header}</Txt>
        <Txt token="meta" color="inkSecondary">
          {alertPeriod(alert)}
        </Txt>
        {showLines && names.length > 0 ? (
          <View style={styles.signs}>
            {names.slice(0, MAX_SIGNS).map((route) => (
              <LineSign key={route.id} route={route} />
            ))}
            {names.length > MAX_SIGNS ? <Txt token="label">{strings.alerts.moreLines(names.length - MAX_SIGNS)}</Txt> : null}
          </View>
        ) : null}
      </View>
    </Pressy>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.x3, paddingVertical: space.x3, minHeight: size.row },
  icon: { marginTop: 1 },
  text: { flex: 1, gap: space.x1 },
  signs: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.x2, marginTop: space.x1 },
});
