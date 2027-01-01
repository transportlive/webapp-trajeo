import type { LucideIcon } from '@/ui/icons';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { radius, size, space } from '@/theme/tokens';
import type { Palette } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { Pressy } from './Pressy';
import { Txt } from './Txt';

interface ButtonProps {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'danger';
  icon?: LucideIcon;
  disabled?: boolean;
  busy?: boolean;
  selected?: boolean;
  hint?: string;
  /** Full wording when the label is short. */
  spoken?: string;
  style?: StyleProp<ViewStyle>;
}

export function Button({ label, onPress, kind = 'secondary', icon: Icon, disabled, busy, selected, hint, spoken, style }: ButtonProps) {
  const palette = usePalette();
  const looks: Record<string, { background: string; border: string; text: keyof Palette }> = {
    primary: { background: palette.accent, border: palette.accent, text: 'accentOn' },
    secondary: { background: 'transparent', border: palette.lineControl, text: 'ink' },
    selected: { background: palette.accentSoft, border: palette.accent, text: 'accent' },
    danger: { background: 'transparent', border: palette.danger, text: 'danger' },
  };
  const look = looks[selected ? 'selected' : kind];
  return (
    <Pressy
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityLabel={spoken ?? label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: Boolean(disabled || busy), busy: Boolean(busy), ...(selected === undefined ? null : { selected }) }}
      style={[styles.button, { backgroundColor: look.background, borderColor: look.border }, style]}
    >
      {busy ? <ActivityIndicator color={palette[look.text]} /> : Icon ? <Icon size={20} strokeWidth={1.75} color={palette[look.text]} /> : null}
      <Txt token="bodyStrong" color={look.text} style={styles.label}>
        {label}
      </Txt>
    </Pressy>
  );
}

/** Text action, for the least important choice of a group. */
export function LinkButton({ label, onPress, icon: Icon, color = 'accent', role = 'button', hint, expanded }: {
  label: string;
  onPress: () => void;
  icon?: LucideIcon;
  color?: keyof Palette;
  role?: 'button' | 'link';
  hint?: string;
  /** For a button that shows or hides what follows it. */
  expanded?: boolean;
}) {
  const palette = usePalette();
  return (
    <Pressy onPress={onPress} accessibilityRole={role} accessibilityLabel={label} accessibilityHint={hint} aria-expanded={expanded} style={styles.link}>
      <Txt token="bodyStrong" color={color} style={styles.linkText}>
        {label}
      </Txt>
      {Icon ? <Icon size={18} strokeWidth={1.75} color={palette[color]} /> : null}
    </Pressy>
  );
}

export function IconButton({ label, icon: Icon, text, onPress, active, raised, color = 'ink', disabled }: {
  label: string;
  icon?: LucideIcon;
  /** Two or three characters, when they say more than an icon. */
  text?: string;
  onPress: () => void;
  active?: boolean;
  raised?: boolean;
  color?: keyof Palette;
  disabled?: boolean;
}) {
  const palette = usePalette();
  return (
    <Pressy
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={label}
      accessibilityState={active === undefined ? undefined : { selected: active }}
      style={[
        styles.icon,
        raised && { backgroundColor: palette.raised, borderRadius: radius.control },
        active && { backgroundColor: palette.accentSoft, borderRadius: radius.control },
      ]}
    >
      {Icon ? <Icon size={size.icon} strokeWidth={1.75} color={active ? palette.accent : palette[color]} /> : null}
      {text ? (
        <Txt token="bodyStrong" color={active ? 'accent' : color}>
          {text}
        </Txt>
      ) : null}
    </Pressy>
  );
}

/** Buttons side by side, stacked when the text no longer fits. */
export function ButtonRow({ children }: { children: React.ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

const styles = StyleSheet.create({
  button: {
    minHeight: size.touch,
    borderWidth: 1,
    borderRadius: radius.control,
    paddingHorizontal: space.x4,
    paddingVertical: space.x2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.x2,
    flexGrow: 1,
    maxWidth: '100%',
  },
  label: { textAlign: 'center', flexShrink: 1 },
  link: { minHeight: size.touch, flexDirection: 'row', alignItems: 'center', gap: space.x2, alignSelf: 'flex-start' },
  linkText: { flexShrink: 1 },
  icon: { width: size.touch, height: size.touch, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.x2 },
});
