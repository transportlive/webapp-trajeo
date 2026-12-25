import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { strings } from '@/i18n';
import type { Alert } from '@/models/alert';
import { size, space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { ChevronDown, ChevronUp, TriangleAlert } from '@/ui/icons';
import { Pressy } from '@/ui/Pressy';
import { Txt } from '@/ui/Txt';
import { AlertList } from './AlertRow';

/** One line until it is touched: five alerts would push the departures off the screen of a phone. */
export function StopAlerts({ alerts }: { alerts: Alert[] }) {
  const palette = usePalette();
  const [open, setOpen] = useState(false);
  if (!alerts.length) return null;
  const Chevron = open ? ChevronUp : ChevronDown;
  const label = strings.alerts.count(alerts.length);
  return (
    <View>
      <Pressy onPress={() => setOpen(!open)} accessibilityLabel={label} aria-expanded={open} style={styles.row}>
        <TriangleAlert size={size.icon} strokeWidth={1.75} color={palette.late} />
        <Txt token="bodyStrong" style={styles.label}>
          {label}
        </Txt>
        <Chevron size={size.icon} strokeWidth={1.75} color={palette.inkSecondary} />
      </Pressy>
      {open ? <AlertList alerts={alerts} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.x3, minHeight: size.touch, marginTop: space.x2 },
  label: { flex: 1 },
});
