import { Redirect } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { serverConfig } from '@/features/config';
import { focusMap } from '@/features/mapScene';
import { preferences } from '@/features/preferences';
import { SlowedStreets, TrafficLegend, TrafficUpdated, useTrafficMessage } from '@/features/traffic/TrafficParts';
import { knownPercent, trafficState, useTrafficOffered } from '@/features/traffic/state';
import { strings } from '@/i18n';
import { bboxOf, decodePolyline } from '@/lib/geo';
import { useStore } from '@/lib/store';
import type { TrafficSection } from '@/models/traffic';
import { space } from '@/theme/tokens';
import { SectionTitle, SwitchRow } from '@/ui/Rows';
import { PeekArea } from '@/ui/Sheet';
import { SheetHeader } from '@/ui/SheetHeader';
import { Notice } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

const show = ({ line }: TrafficSection) => {
  const bbox = bboxOf(decodePolyline(line).map(([lon, lat]) => ({ lat, lon })));
  if (bbox) focusMap({ bbox });
};

/** Without the layer this address is like any other that does not exist: it gives nothing away. */
export default function TrafficPage() {
  const isKnown = useStore(serverConfig, (state) => state.config !== null);
  const offered = useTrafficOffered();
  if (offered) return <TrafficSheet />;
  return isKnown ? <Redirect href="/" /> : <SheetHeader title={strings.common.loading} />;
}

/** The traffic seen from the buses: what is slow around here, and what the layer can and cannot say. */
function TrafficSheet() {
  const on = useStore(preferences, (state) => state.showTraffic);
  const { status, view } = useStore(trafficState, (state) => state);
  const message = useTrafficMessage();
  const percent = view && knownPercent(view);
  const isFirstDays = Boolean(view?.items.length) && view!.items.every(({ reference }) => reference === 'timetable');
  return (
    <View>
      <PeekArea>
        <SheetHeader title={strings.traffic.title}>
          <TrafficUpdated />
        </SheetHeader>
        <SwitchRow label={strings.traffic.show} value={on} onChange={(showTraffic) => preferences.set({ showTraffic })} />
      </PeekArea>
      {message ? <Notice text={message} /> : null}
      {view?.demo ? <Notice text={strings.traffic.demo} tone="late" /> : null}
      {status === 'known' && view ? (
        <>
          <SectionTitle>{strings.traffic.slowed}</SectionTitle>
          {percent === null ? null : <Meta>{strings.traffic.known(percent)}</Meta>}
          {isFirstDays ? <Notice text={strings.traffic.firstDays} /> : null}
          <SlowedStreets onOpen={show} />
        </>
      ) : null}
      <SectionTitle>{strings.traffic.legend}</SectionTitle>
      <TrafficLegend />
      <SectionTitle>{strings.traffic.how}</SectionTitle>
      <Txt>{strings.traffic.howText(view?.windowMinutes ?? 20)}</Txt>
      <Txt style={styles.paragraph}>{strings.traffic.busesOnly}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  paragraph: { marginTop: space.x3 },
});
