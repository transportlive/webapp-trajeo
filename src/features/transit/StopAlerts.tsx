import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { network } from '@/features/network';
import { strings } from '@/i18n';
import { closesStop, byImportance } from '@/lib/stopAlerts';
import { useStore } from '@/lib/store';
import type { Alert } from '@/models/alert';
import { size, space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { ChevronDown, ChevronUp, TriangleAlert } from '@/ui/icons';
import { Pressy } from '@/ui/Pressy';
import { Meta, spokenIn, Txt } from '@/ui/Txt';
import { AlertList } from './AlertRow';

/** More names of lines than this say less than none. */
const MAX_LINES = 3;

/**
 * Folded until it is touched: five alerts would push the departures off the screen of a phone. The most
 * important one is always named, so that nobody waits at a stop that is not served.
 */
export function StopAlerts({ alerts, stopId, platforms }: { alerts: Alert[]; stopId: string; platforms: number }) {
  const palette = usePalette();
  const byId = useStore(network, (state) => state.byId);
  const [open, setOpen] = useState(false);
  const sorted = byImportance(alerts);
  const first = sorted[0];
  if (!first) return null;
  const Chevron = open ? ChevronUp : ChevronDown;
  const lines = [...new Set(first.routeIds.flatMap((id) => byId.get(id)?.shortName ?? []))];
  const closed = closesStop(first) ? strings.alerts.notServed(platforms < 2 || first.stopIds.includes(stopId), lines.length > MAX_LINES ? [] : lines) : null;
  const count = strings.alerts.count(sorted.length);
  const others = sorted.length > 1 ? strings.alerts.others(sorted.length - 1) : null;
  return (
    <View>
      <Pressy
        onPress={() => setOpen(!open)}
        accessibilityLabel={[closed, open ? count : first.header, open ? null : others].filter(Boolean).join('. ')}
        aria-expanded={open}
        style={styles.row}
      >
        <TriangleAlert size={size.icon} strokeWidth={1.75} color={palette.late} />
        <View style={styles.text}>
          {closed ? <Txt token="bodyStrong">{closed}</Txt> : null}
          {open ? (
            <Txt token={closed ? 'body' : 'bodyStrong'}>{count}</Txt>
          ) : (
            <Txt token={closed ? 'body' : 'bodyStrong'} numberOfLines={2} {...spokenIn(first.language)}>
              {first.header}
            </Txt>
          )}
          {others && !open ? <Meta>{others}</Meta> : null}
        </View>
        <Chevron size={size.icon} strokeWidth={1.75} color={palette.inkSecondary} />
      </Pressy>
      {open ? <AlertList alerts={sorted} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.x3, minHeight: size.touch, marginTop: space.x2 },
  text: { flex: 1 },
});
