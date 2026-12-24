import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { strings } from '@/i18n';
import { formatStopName } from '@/lib/network';
import { formatClock, formatDeparture } from '@/lib/time';
import { size, space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { Pressy } from '@/ui/Pressy';
import { Txt } from '@/ui/Txt';

export interface TimelineStop {
  key: string;
  name: string;
  scheduled?: number | null;
  expected?: number | null;
  skipped?: boolean;
  /** Extra words under the name: a vehicle here, a followed stop. */
  note?: string | null;
  marked?: boolean;
}

/** Vertical list of stops, shared by the vehicle, line and trip pages. */
export const StopTimeline = memo(function StopTimeline({ stops, now, onPress }: {
  stops: TimelineStop[];
  /** Null when no times are shown. */
  now: number | null;
  onPress?: (key: string) => void;
}) {
  const palette = usePalette();
  return (
    <View role="list">
      {stops.map((item, index) => {
        const { stop, locality } = formatStopName(item.name);
        const at = item.expected ?? item.scheduled ?? null;
        const when = now !== null && at !== null ? formatDeparture(at, now) : null;
        const changed = item.expected && item.scheduled && Math.abs(item.expected - item.scheduled) >= 60;
        const time = item.skipped ? strings.vehicle.skipped : when;
        const detail = [locality, item.note].filter(Boolean).join(' · ');
        return (
          <View key={item.key} role="listitem">
            <Pressy
              disabled={!onPress}
              onPress={() => onPress?.(item.key)}
              accessibilityLabel={[stop, detail, time && strings.time.inMinutes(time), at && !item.expected && !item.skipped && strings.time.scheduled]
                .filter(Boolean)
                .join(', ')}
              style={[styles.row, { opacity: 1 }]}
            >
              <View style={styles.rail}>
                <View style={[styles.track, { backgroundColor: index === 0 ? 'transparent' : palette.ink }]} />
                <View
                  style={[
                    styles.dot,
                    { borderColor: item.marked ? palette.accent : palette.ink, backgroundColor: item.marked ? palette.accent : palette.raised },
                  ]}
                />
                <View style={[styles.track, { backgroundColor: index === stops.length - 1 ? 'transparent' : palette.ink }]} />
              </View>
              <View style={styles.text}>
                <Txt token="bodyStrong" style={item.skipped && styles.struck}>
                  {stop}
                </Txt>
                {detail ? (
                  <Txt token="meta" color={item.marked ? 'accent' : 'inkSecondary'}>
                    {detail}
                  </Txt>
                ) : null}
              </View>
              {time ? (
                <View style={styles.time}>
                  <Txt token={item.expected ? 'bodyStrong' : 'body'} color={item.skipped ? 'danger' : 'ink'}>
                    {time}
                  </Txt>
                  {item.skipped ? null : item.expected ? (
                    changed ? (
                      <Txt token="label" color="inkSecondary" style={styles.struck}>
                        {formatClock(item.scheduled!)}
                      </Txt>
                    ) : null
                  ) : (
                    <Txt token="label" color="inkSecondary">
                      {strings.time.scheduled}
                    </Txt>
                  )}
                </View>
              ) : null}
            </Pressy>
          </View>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.x3, minHeight: size.touch },
  rail: { width: 14, alignItems: 'center' },
  track: { flex: 1, width: 3 },
  dot: { width: 13, height: 13, borderRadius: 7, borderWidth: 3 },
  text: { flex: 1, justifyContent: 'center', paddingVertical: space.x1 },
  time: { alignItems: 'flex-end', justifyContent: 'center' },
  struck: { textDecorationLine: 'line-through' },
});
