import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useMapFilter } from '@/features/carriers';
import { NetworkFilterChips } from '@/features/NetworkFilterChips';
import { preferences } from '@/features/preferences';
import { TrafficSwitch } from '@/features/traffic/TrafficParts';
import { strings } from '@/i18n';
import { NO_FILTER, isFiltered } from '@/lib/networkFilter';
import { useStore } from '@/lib/store';
import { useEscape } from '@/lib/useEscape';
import { radius, space } from '@/theme/tokens';
import { usePalette, useScheme } from '@/theme/useTheme';
import { IconButton, LinkButton } from '@/ui/Button';
import { X } from '@/ui/icons';
import { SwitchRow } from '@/ui/Rows';
import { Meta, Txt } from '@/ui/Txt';

/** Look of everything that stands on the map. */
export function useFloating() {
  const palette = usePalette();
  const dark = useScheme() === 'dark';
  return {
    backgroundColor: palette.raised,
    borderRadius: radius.control,
    borderWidth: dark ? 1 : 0,
    borderColor: palette.lineSubtle,
    ...(dark ? null : { boxShadow: '0 2px 8px rgba(10,16,18,0.18)' }),
  };
}

function Panel({ title, onClose, maxHeight, children }: { title: string; onClose: () => void; maxHeight: number; children: React.ReactNode }) {
  const floating = useFloating();
  useEscape(onClose);
  return (
    <View style={[styles.panel, floating, { maxHeight }]}>
      <ScrollView>
        <View style={styles.header}>
          <Txt token="heading" heading style={styles.grow}>
            {title}
          </Txt>
          <IconButton label={strings.common.close} icon={X} onPress={onClose} />
        </View>
        {children}
      </ScrollView>
    </View>
  );
}

/** On a tight map the panel also holds the controls that left the column. */
export function LayersPanel({ onClose, maxHeight, children }: { onClose: () => void; maxHeight: number; children?: React.ReactNode }) {
  const { lateOnly, followedOnly, showStops, showDetours } = useStore(preferences, (state) => state);
  return (
    <Panel title={strings.map.layers} onClose={onClose} maxHeight={maxHeight}>
      {children}
      <SwitchRow label={strings.map.lateOnly} value={lateOnly} onChange={(value) => preferences.set({ lateOnly: value })} />
      <SwitchRow label={strings.map.followedOnly} value={followedOnly} onChange={(value) => preferences.set({ followedOnly: value })} />
      <SwitchRow label={strings.map.stops} value={showStops} onChange={(value) => preferences.set({ showStops: value })} />
      <TrafficSwitch onLeave={onClose} />
      <SwitchRow label={strings.detour.layer} value={showDetours} onChange={(value) => preferences.set({ showDetours: value })} />
      <LinkButton
        label={strings.detour.all}
        onPress={() => {
          onClose();
          router.push('/detours');
        }}
      />
      <LinkButton
        label={strings.map.allAlerts}
        onPress={() => {
          onClose();
          router.push('/alerts');
        }}
      />
    </Panel>
  );
}

/** Carriers and kinds on the map. Kept on the device. */
export function FilterPanel({ onClose, maxHeight }: { onClose: () => void; maxHeight: number }) {
  const filter = useMapFilter();
  return (
    <Panel title={strings.carriers.filterTitle} onClose={onClose} maxHeight={maxHeight}>
      <NetworkFilterChips filter={filter} onChange={(mapFilter) => preferences.set({ mapFilter })} />
      {isFiltered(filter) ? (
        <LinkButton label={strings.carriers.filterReset} onPress={() => preferences.set({ mapFilter: NO_FILTER })} />
      ) : (
        <Meta style={styles.note}>{strings.carriers.filterNote}</Meta>
      )}
    </Panel>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  panel: { maxWidth: 340, paddingHorizontal: space.x4, paddingBottom: space.x2 },
  header: { flexDirection: 'row', alignItems: 'center' },
  note: { marginVertical: space.x2 },
});
