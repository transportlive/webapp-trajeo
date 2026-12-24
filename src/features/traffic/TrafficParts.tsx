import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { preferences } from '@/features/preferences';
import { slowedSections, trafficState, useTrafficOffered } from '@/features/traffic/state';
import { strings } from '@/i18n';
import { useStore } from '@/lib/store';
import { formatClock } from '@/lib/time';
import { TRAFFIC_WIDTHS, trafficColor } from '@/map/traffic';
import type { TrafficSection, TrafficState } from '@/models/traffic';
import { space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { LinkButton } from '@/ui/Button';
import { Divided, ListRow, SwitchRow } from '@/ui/Rows';
import { PeekArea } from '@/ui/Sheet';
import { SheetHeader } from '@/ui/SheetHeader';
import { Meta, Txt } from '@/ui/Txt';

const STATES: TrafficState[] = ['free', 'slow', 'jammed'];

/** The line of a state as the map draws it. */
function Sample({ state }: { state: TrafficState }) {
  const palette = usePalette();
  return (
    <View style={[styles.sample, { height: TRAFFIC_WIDTHS[state], backgroundColor: trafficColor(palette)[state] }]}>
      {state === 'jammed' ? [0, 1, 2].map((dash) => <View key={dash} style={[styles.dash, { backgroundColor: palette.raised }]} />) : null}
    </View>
  );
}

export function TrafficLegend() {
  return (
    <View style={styles.legend}>
      {STATES.map((state) => (
        <View key={state} style={styles.entry}>
          <Sample state={state} />
          <Txt token="label">{strings.traffic.states[state]}</Txt>
        </View>
      ))}
      <Txt token="label" color="inkSecondary">{strings.traffic.unknown}</Txt>
    </View>
  );
}

/** One sentence for each state but the good one, where the streets speak for themselves. */
export function useTrafficMessage(): string | null {
  const status = useStore(trafficState, (state) => state.status);
  switch (status) {
    case 'far':
      return strings.traffic.zoom;
    case 'loading':
      return strings.traffic.loading;
    case 'failed':
      return strings.traffic.failed;
    case 'starting':
      return strings.traffic.starting;
    case 'few':
      return strings.traffic.few;
    case 'off':
    case 'known':
      return null;
  }
}

export function TrafficUpdated() {
  const view = useStore(trafficState, (state) => state.view);
  if (!view?.time) return null;
  return <Meta>{[view.demo && strings.traffic.demoShort, strings.traffic.updated(formatClock(view.time))].filter(Boolean).join(' · ')}</Meta>;
}

/** In the panel of the layers: nothing on a server that does not offer it. */
export function TrafficSwitch({ onLeave }: { onLeave: () => void }) {
  const offered = useTrafficOffered();
  const on = useStore(preferences, (state) => state.showTraffic);
  const message = useTrafficMessage();
  if (!offered) return null;
  return (
    <View>
      <SwitchRow label={strings.traffic.title} value={on} onChange={(showTraffic) => preferences.set({ showTraffic })} />
      {on ? (
        <>
          <TrafficLegend />
          {message ? <Meta>{message}</Meta> : <TrafficUpdated />}
          <LinkButton
            label={strings.traffic.details}
            onPress={() => {
              onLeave();
              router.push('/traffic');
            }}
          />
        </>
      ) : null}
    </View>
  );
}

/** On the map: a layer that shows nothing must say why, or the streets would seem free. */
export function TrafficNotice({ style }: { style: StyleProp<ViewStyle> }) {
  const message = useTrafficMessage();
  if (!message) return null;
  return (
    <View accessibilityLiveRegion="polite" style={style}>
      <Txt token="label">{message}</Txt>
    </View>
  );
}

function SectionRow({ section, onPress }: { section: TrafficSection; onPress?: () => void }) {
  const { from, to, state } = section;
  return (
    <Divided>
      <ListRow
        lead={<View style={styles.lead}><Sample state={state} /></View>}
        title={from && to ? strings.traffic.between(from, to) : strings.traffic.street}
        detail={strings.traffic.section(section)}
        onPress={onPress}
      />
    </Divided>
  );
}

const MAX_ROWS = 30;

/** The same as the colours of the map, in words. */
export function SlowedStreets({ onOpen }: { onOpen: (section: TrafficSection) => void }) {
  const view = useStore(trafficState, (state) => state.view);
  const slowed = slowedSections(view?.items ?? []);
  if (!slowed.length) return <Txt>{strings.traffic.noneSlowed}</Txt>;
  return (
    <View>
      {slowed.slice(0, MAX_ROWS).map((section) => <SectionRow key={section.id} section={section} onPress={() => onOpen(section)} />)}
      {slowed.length > MAX_ROWS ? <Meta>{strings.traffic.more(slowed.length - MAX_ROWS)}</Meta> : null}
    </View>
  );
}

/** What was touched on the map: often both directions of a street. */
export function TouchedStreets({ ids, onClose }: { ids: number[]; onClose: () => void }) {
  const view = useStore(trafficState, (state) => state.view);
  const sections = ids.flatMap((id) => view?.items.find((item) => item.id === id) ?? []);
  return (
    <View>
      <PeekArea>
        <SheetHeader title={strings.traffic.here} onClose={onClose}>
          <TrafficUpdated />
        </SheetHeader>
        {sections.slice(0, 1).map((section) => <SectionRow key={section.id} section={section} />)}
        {sections.length ? null : <Txt>{strings.traffic.gone}</Txt>}
      </PeekArea>
      {sections.slice(1).map((section) => <SectionRow key={section.id} section={section} />)}
      <Meta style={styles.note}>{strings.traffic.busesOnly}</Meta>
      <LinkButton label={strings.traffic.details} onPress={() => router.push('/traffic')} />
    </View>
  );
}

const styles = StyleSheet.create({
  legend: { gap: space.x1, paddingBottom: space.x2 },
  entry: { flexDirection: 'row', alignItems: 'center', gap: space.x3 },
  sample: { width: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly' },
  dash: { width: 6, height: 2.5 },
  lead: { height: 24, justifyContent: 'center' },
  note: { marginTop: space.x3 },
});
