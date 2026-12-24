import { ChevronRight, Check } from '@/ui/icons';
import { Platform, StyleSheet, Switch, View } from 'react-native';
import type { AccessibilityActionEvent, AccessibilityActionInfo } from 'react-native';
import { size, space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { Pressy } from './Pressy';
import { Meta, Txt } from './Txt';

export function Divider() {
  const palette = usePalette();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: palette.lineSubtle }} />;
}

/** One item of a list and the line under it. */
export function Divided({ children }: { children: React.ReactNode }) {
  return (
    <View>
      {children}
      <Divider />
    </View>
  );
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
export function ListRow({ title, detail, tags, lead, trail, onPress, label, chevron = true, actions, onAction }: {
  title: string;
  detail?: string | null;
  /** Badges before the detail. `label` must say them. */
  tags?: React.ReactNode;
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
      {detail || tags ? lead : lead && <View>{lead}</View>}
      <View style={styles.grow}>
        <Txt token="bodyStrong">{title}</Txt>
        {tags ? (
          <View style={styles.tags}>
            {tags}
            {detail ? <Meta style={styles.beside}>{detail}</Meta> : null}
          </View>
        ) : detail ? (
          <Meta>
            {detail}
          </Meta>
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

export function SwitchRow({ label, detail, value, onChange }: { label: string; detail?: string; value: boolean; onChange: (value: boolean) => void }) {
  const palette = usePalette();
  return (
    <View style={[styles.row, styles.wrap]}>
      <View style={styles.switchText}>
        <Txt>{label}</Txt>
        {detail ? (
          <Meta>
            {detail}
          </Meta>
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
  tags: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.x2 },
  beside: { flexShrink: 1 },
  wrap: { flexWrap: 'wrap' },
  top: { alignItems: 'flex-start' },
  box: { width: 26, height: 26, borderWidth: 2, borderRadius: 5, alignItems: 'center', justifyContent: 'center' },
});
