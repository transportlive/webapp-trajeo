import { Tabs, useIsFocused } from 'expo-router';
import { Bookmark, Map, Route } from '@/ui/icons';
import type { LucideIcon } from '@/ui/icons';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { strings } from '@/i18n';
import { radius, size, space } from '@/theme/tokens';
import { useLayout, usePalette } from '@/theme/useTheme';
import { Pressy } from '@/ui/Pressy';
import { Txt } from '@/ui/Txt';

const TABS: Record<string, { name: keyof typeof strings.tabs; icon: LucideIcon }> = {
  '(map)': { name: 'map', icon: Map },
  trip: { name: 'trip', icon: Route },
  following: { name: 'following', icon: Bookmark },
};

type TabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];

/** Bottom bar on phones, left rail on wide screens. */
function TabBar({ state, navigation }: TabBarProps) {
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const { wide } = useLayout();
  return (
    <View
      role="tablist"
      style={[
        wide ? styles.rail : styles.bar,
        { backgroundColor: palette.raised, borderColor: palette.lineSubtle },
        wide ? { paddingTop: insets.top + space.x4 } : { paddingBottom: insets.bottom },
      ]}
    >
      {state.routes.map((route, index) => {
        const tab = TABS[route.name];
        if (!tab) return null;
        const selected = state.index === index;
        const Icon = tab.icon;
        return (
          <Pressy
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            aria-selected={selected}
            accessibilityLabel={strings.tabs[tab.name]}
            onPress={() => {
              const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!selected && !event.defaultPrevented) navigation.navigate(route.name);
            }}
            style={[styles.tab, wide && styles.railTab]}
          >
            <View style={[styles.mark, { backgroundColor: selected ? palette.accent : 'transparent' }]} />
            <Icon size={24} strokeWidth={selected ? 2.25 : 1.75} color={selected ? palette.accent : palette.inkSecondary} />
            <Txt token="label" color={selected ? 'accent' : 'inkSecondary'} maxFontSizeMultiplier={1.3}>
              {strings.tabs[tab.name]}
            </Txt>
          </Pressy>
        );
      })}
    </View>
  );
}

/** The web only paints the current tab above the others: hidden ones must leave the keyboard order too. */
function TabScreen({ children }: { children: React.ReactNode }) {
  const focused = useIsFocused();
  return <View style={[styles.screen, Platform.OS === 'web' && !focused && styles.hidden]}>{children}</View>;
}

export default function TabsLayout() {
  const { wide } = useLayout();
  return (
    <Tabs
      // Each change of tab is a step back: the browser counts them to know where it goes back to.
      backBehavior="fullHistory"
      screenOptions={{ headerShown: false, tabBarPosition: wide ? 'left' : 'bottom' }}
      screenLayout={({ children }) => <TabScreen>{children}</TabScreen>}
      tabBar={(props) => <TabBar {...props} />}
    >
      <Tabs.Screen name="(map)" options={{ title: strings.tabs.map }} />
      <Tabs.Screen name="trip" options={{ title: strings.tabs.trip }} />
      <Tabs.Screen name="following" options={{ title: strings.tabs.following }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  hidden: { display: 'none' },
  bar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth },
  rail: { width: 88, borderRightWidth: StyleSheet.hairlineWidth, gap: space.x2 },
  tab: { flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 2 },
  railTab: { flex: 0, minHeight: size.row + 8 },
  mark: { position: 'absolute', top: 0, width: 28, height: 3, borderRadius: radius.sign },
});
