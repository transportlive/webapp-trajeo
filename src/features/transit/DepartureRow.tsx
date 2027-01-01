import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Departure } from '@/models/departure';
import { useCarrier } from '@/features/carriers';
import { useRoute } from '@/features/network';
import { LineSign } from '@/features/transit/LineSign';
import { strings } from '@/i18n';
import { placeName } from '@/i18n/names';
import { kindOfRoute, platformText } from '@/lib/network';
import { delayState, formatClock, formatDelay, formatDeparture } from '@/lib/time';
import { size, space } from '@/theme/tokens';
import { useLayout } from '@/theme/useTheme';
import { DelayText } from '@/ui/Delay';
import { Pressy } from '@/ui/Pressy';
import { Meta, Txt } from '@/ui/Txt';

export const DepartureRow = memo(function DepartureRow({ departure, now, delay, showSource, onPress }: {
  departure: Departure;
  now: number;
  delay?: number | null;
  /** Says where the expected time comes from. */
  showSource?: boolean;
  onPress: (departure: Departure) => void;
}) {
  const { largeText } = useLayout();
  const route = useRoute(departure.routeId);
  const at = departure.expected ?? departure.scheduled;
  const when = formatDeparture(at, now);
  const gap = delay ?? (departure.expected === null ? null : departure.expected - departure.scheduled);
  const headsign = placeName(departure.headsign ?? route?.longName ?? '');
  const detail = departure.cancelled ? strings.delay.canceled : formatDelay(gap);
  const carrier = useCarrier(departure.carrierId);
  const kind = kindOfRoute(route);
  const platform = platformText(departure.platform, kind);
  const source =
    !showSource || departure.cancelled || departure.expected === null
      ? null
      : departure.source === 'operator'
        ? strings.stop.source.operator(carrier?.shortName)
        : departure.source === 'computed'
          ? strings.stop.source.computed
          : null;
  const extra = [platform, source].filter(Boolean).join(' · ');
  const label = strings.stop.spoken(route?.shortName ?? '?', headsign, strings.time.inMinutes(when), [detail, platform, source].filter(Boolean).join(', '));
  const minutes = /^(\d+) (min)$/.exec(when);
  return (
    <Pressy
      onPress={() => onPress(departure)}
      accessibilityLabel={label}
      style={[styles.row, largeText && styles.wrap]}
    >
      <LineSign route={route ?? { shortName: '?', color: null }} />
      <View style={[styles.grow, largeText && styles.fullWidth]}>
        <Txt token="bodyStrong">{headsign}</Txt>
        <DelayText delay={gap} cancelled={departure.cancelled} />
        {extra ? <Meta>{extra}</Meta> : null}
      </View>
      <View style={styles.when}>
        {gap !== null && !departure.cancelled && delayState(gap) !== 'onTime' ? (
          <Txt token="label" color="inkSecondary" style={styles.struck}>
            {formatClock(departure.scheduled)}
          </Txt>
        ) : null}
        <View style={styles.minutes}>
          <Txt token={when.length > 5 && !minutes ? 'bodyStrong' : 'minutes'} style={departure.cancelled && styles.struck}>
            {minutes ? minutes[1] : when}
          </Txt>
          {minutes ? <Txt token="label">{minutes[2]}</Txt> : null}
        </View>
      </View>
    </Pressy>
  );
});

const styles = StyleSheet.create({
  row: { minHeight: size.row, flexDirection: 'row', alignItems: 'center', gap: space.x3, paddingVertical: space.x2 },
  wrap: { flexWrap: 'wrap' },
  grow: { flex: 1 },
  fullWidth: { minWidth: '60%' },
  when: { alignItems: 'flex-end' },
  minutes: { flexDirection: 'row', alignItems: 'baseline', gap: 3 },
  struck: { textDecorationLine: 'line-through' },
});
