import { ChevronRight, Check } from '@/ui/icons';
import { memo } from 'react';
import { Platform, StyleSheet, Switch, View } from 'react-native';
import type { AccessibilityActionEvent, AccessibilityActionInfo } from 'react-native';
import type { Departure, Route } from '@/api/types';
import { useRoute } from '@/features/network';
import { strings } from '@/i18n';
import { delayState, formatClock, formatDelay, formatDeparture } from '@/lib/time';
import { formatHeadsign } from '@/lib/network';
import { size, space } from '@/theme/tokens';
import { useLayout, usePalette } from '@/theme/useTheme';
import { DelayText } from './Delay';
import { LineSign, useRouteContext } from './LineSign';
import { Pressy } from './Pressy';
import { Txt } from './Txt';

export function Divider() {
  const palette = usePalette();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: palette.lineSubtle }} />;
}

export function SectionTitle({ children, action }: { children: string; action?: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Txt token="heading" heading style={styles.grow}>
        {children}
      </Txt>
      {action}
    </View>
  );
}

/** Generic list line: one element for a screen reader. */
export function ListRow({ title, detail, lead, trail, onPress, label, chevron = true, actions, onAction }: {
  title: string;
  detail?: string | null;
  lead?: React.ReactNode;
  trail?: React.ReactNode;
  onPress?: () => void;
  label?: string;
  chevron?: boolean;
  actions?: AccessibilityActionInfo[];
  onAction?: (event: AccessibilityActionEvent) => void;
}) {
  const palette = usePalette();
  const content = (
    <>
      {/* Beside two lines the sign aligns with the first, beside one it is centred. */}
      {detail ? lead : lead && <View>{lead}</View>}
      <View style={styles.grow}>
        <Txt token="bodyStrong">{title}</Txt>
        {detail ? (
          <Txt token="meta" color="inkSecondary">
            {detail}
          </Txt>
        ) : null}
      </View>
      {trail}
      {onPress && chevron ? <ChevronRight size={20} strokeWidth={1.75} color={palette.inkSecondary} /> : null}
    </>
  );
  const accessibilityLabel = label ?? [title, detail].filter(Boolean).join(', ');
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={accessibilityLabel} style={styles.row}>
        {content}
      </View>
    );
  }
  return (
    <Pressy
      onPress={onPress}
      accessibilityLabel={accessibilityLabel}
      accessibilityActions={actions}
      onAccessibilityAction={onAction}
      style={styles.row}
    >
      {content}
    </Pressy>
  );
}

export const RouteRow = memo(function RouteRow({ route, detail, onPress, trail }: {
  route: Route;
  detail?: string | null;
  onPress?: (route: Route) => void;
  trail?: React.ReactNode;
}) {
  const context = useRouteContext(route);
  const secondary = [context, detail].filter(Boolean).join(' · ');
  return (
    <ListRow
      lead={<LineSign route={route} />}
      title={route.longName}
      detail={secondary}
      label={[strings.common.line(route.shortName), route.longName, secondary].filter(Boolean).join(', ')}
      onPress={onPress ? () => onPress(route) : undefined}
      trail={trail}
    />
  );
});

export const DepartureRow = memo(function DepartureRow({ departure, now, delay, onPress }: {
  departure: Departure;
  now: number;
  delay?: number | null;
  onPress: (departure: Departure) => void;
}) {
  const { largeText } = useLayout();
  const route = useRoute(departure.routeId);
  const at = departure.expected ?? departure.scheduled;
  const when = formatDeparture(at, now);
  const gap = delay ?? (departure.expected === null ? null : departure.expected - departure.scheduled);
  const headsign = formatHeadsign(departure.headsign ?? route?.longName ?? '');
  const detail = departure.cancelled ? strings.delay.canceled : formatDelay(gap);
  const label = strings.stop.spoken(route?.shortName ?? '?', headsign, strings.time.inMinutes(when), detail);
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

export function SwitchRow({ label, detail, value, onChange }: { label: string; detail?: string; value: boolean; onChange: (value: boolean) => void }) {
  const palette = usePalette();
  return (
    <View style={[styles.row, styles.wrap]}>
      <View style={styles.switchText}>
        <Txt>{label}</Txt>
        {detail ? (
          <Txt token="meta" color="inkSecondary">
            {detail}
          </Txt>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        accessibilityLabel={label}
        style={Platform.OS === 'web' ? styles.switch : null}
        trackColor={{ false: palette.lineControl, true: palette.accent }}
        thumbColor={palette.raised}
        {...({ activeThumbColor: palette.raised } as object)}
      />
    </View>
  );
}

export function CheckRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  const palette = usePalette();
  return (
    <Pressy
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      aria-checked={checked}
      accessibilityLabel={label}
      onPress={() => onChange(!checked)}
      style={[styles.row, styles.top]}
    >
      <View
        style={[
          styles.box,
          { borderColor: checked ? palette.accent : palette.lineControl, backgroundColor: checked ? palette.accent : 'transparent' },
        ]}
      >
        {checked ? <Check size={18} strokeWidth={2.5} color={palette.accentOn} /> : null}
      </View>
      <Txt style={styles.grow}>{label}</Txt>
    </Pressy>
  );
}

const styles = StyleSheet.create({
  /** 20 px high by default in a browser: too small for a finger. */
  switch: { height: 28 },
  section: { flexDirection: 'row', alignItems: 'center', gap: space.x2, minHeight: size.touch, marginTop: space.x3 },
  grow: { flex: 1 },
  // The switch goes under its text when both no longer fit.
  switchText: { flexGrow: 1, flexShrink: 1, flexBasis: 100 },
  row: { minHeight: size.row, flexDirection: 'row', alignItems: 'center', gap: space.x3, paddingVertical: space.x2 },
  wrap: { flexWrap: 'wrap' },
  fullWidth: { minWidth: '60%' },
  top: { alignItems: 'flex-start' },
  when: { alignItems: 'flex-end' },
  minutes: { flexDirection: 'row', alignItems: 'baseline', gap: 3 },
  struck: { textDecorationLine: 'line-through' },
  box: { width: 26, height: 26, borderWidth: 2, borderRadius: 5, alignItems: 'center', justifyContent: 'center' },
});
