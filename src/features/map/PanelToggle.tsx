import { StyleSheet } from 'react-native';
import { useFloating } from '@/features/map/MapPanels';
import { strings } from '@/i18n';
import { radius, size } from '@/theme/tokens';
import { useLayout, usePalette } from '@/theme/useTheme';
import { ChevronDown, ChevronUp, PanelLeftClose, PanelLeftOpen } from '@/ui/icons';
import { Pressy } from '@/ui/Pressy';

/** On the edge of the panel, at the same place in both states: the focus stays on it. */
export function PanelToggle({ collapsed, onPress }: { collapsed: boolean; onPress: () => void }) {
  const palette = usePalette();
  const floating = useFloating();
  const { wide } = useLayout();
  const Icon = wide ? (collapsed ? PanelLeftOpen : PanelLeftClose) : collapsed ? ChevronUp : ChevronDown;
  return (
    <Pressy
      onPress={onPress}
      accessibilityLabel={collapsed ? strings.map.showPanel : strings.map.hidePanel}
      aria-expanded={!collapsed}
      style={[floating, styles.button, wide && styles.edge]}
    >
      <Icon size={size.icon} strokeWidth={1.75} color={palette.ink} />
    </Pressy>
  );
}

const styles = StyleSheet.create({
  button: { width: size.touch, height: size.touch, alignItems: 'center', justifyContent: 'center' },
  edge: { borderTopLeftRadius: 0, borderBottomLeftRadius: 0, borderTopRightRadius: radius.control, borderBottomRightRadius: radius.control, borderLeftWidth: 0 },
});
