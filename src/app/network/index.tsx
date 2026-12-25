import { router } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api';
import { CarrierStatusList } from '@/features/CarrierStatusList';
import { mapDriver } from '@/features/mapDriver';
import { network } from '@/features/network';
import { strings } from '@/i18n';
import { colon, formatNumber } from '@/i18n/formats';
import { useFeedMode } from '@/features/config';
import { toServiceTime, useServiceNow } from '@/lib/clock';
import { useResource, useResourceFor } from '@/api/resource';
import { useStore } from '@/lib/store';
import { formatAge, formatClock } from '@/lib/time';
import { fonts, radius, space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { Divider, ListRow, SectionTitle } from '@/ui/Rows';
import { Screen } from '@/ui/Screen';
import { Notice, Pending } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

export default function NetworkScreen() {
  const palette = usePalette();
  const now = useServiceNow(1_000);
  const mode = useFeedMode();
  const byId = useStore(network, (state) => state.byId);
  const stats = useResource('open/stats', api.stats, { staleMs: 15_000, pollMs: 30_000 });
  // The four steps follow one real fix: any vehicle seen on the map, or none.
  const sampleHandle = useMemo(() => mapDriver.anyHandle(), []);
  const sample = useResourceFor(sampleHandle, (handle) => `vehicle/${handle}`, api.vehicle, {
    staleMs: 5_000,
    pollMs: 15_000,
  });
  const vehicle = sample.data;

  const data = stats.data;
  const percent = data && data.measured > 0 ? Math.round((data.onTime / data.measured) * 100) : null;
  const states = data
    ? [
        { label: strings.network.table.onTime, value: data.onTime },
        { label: strings.network.table.late, value: data.late },
        { label: strings.network.table.early, value: data.early },
      ]
    : [];
  const line = byId.get(vehicle?.routeId ?? '')?.shortName;
  const moments: (string | null)[] = vehicle
    ? [
        `${strings.network.position} ${formatClock(vehicle.positionTime)}, ${formatAge(now - vehicle.positionTime)}`,
        `${strings.network.published} ${formatClock(vehicle.feedTime)}`,
        null,
        sample.updatedAt ? `${strings.network.displayed} ${formatClock(toServiceTime(sample.updatedAt))}` : null,
      ]
    : [];

  return (
    <Screen>
      {mode === 'replay' ? <Notice text={strings.map.replay} /> : null}
      <Pending resource={stats} />
      {data ? (
        <View>
          <View accessible>
            <Txt style={styles.huge} color="ink">
              {formatNumber(data.vehicles)}
            </Txt>
            <Txt token="heading">
              {strings.network.running(data.vehicles).replace(/^[\d\s.,\u202f\u00a0]+/, '')}
              {` ${strings.network.at(formatClock(data.feedTime))}`}
            </Txt>
            {percent === null ? null : <Txt>{strings.network.onTime(percent)}</Txt>}
          </View>
          <View style={styles.table}>
            {states.map(({ label, value }) => (
              <View key={label} accessible accessibilityLabel={`${label}${colon()} ${value}`} style={styles.stateRow}>
                <Txt style={styles.stateLabel}>{label}</Txt>
                <View style={[styles.track, { backgroundColor: palette.sunken }]}>
                  <View style={[styles.fill, { backgroundColor: palette.ink, width: `${data.measured ? (value / data.measured) * 100 : 0}%` }]} />
                </View>
                <Txt token="bodyStrong" style={styles.value}>
                  {formatNumber(value)}
                </Txt>
              </View>
            ))}
            <Divider />
            <ListRow title={strings.network.table.cancelled} trail={<Txt token="bodyStrong">{formatNumber(data.cancelledTrips)}</Txt>} />
            <Divider />
            <ListRow title={strings.network.table.routes} trail={<Txt token="bodyStrong">{formatNumber(data.activeRoutes)}</Txt>} />
          </View>
          <Meta>
            {strings.network.measured(data.measured, data.onTimeDefinitionSeconds)}
          </Meta>
        </View>
      ) : null}

      <Divider />
      <ListRow title={strings.statistics.open} detail={strings.statistics.openDetail} onPress={() => router.push('/network/statistics')} />
      <Divider />

      <CarrierStatusList />

      <SectionTitle>{strings.network.understand}</SectionTitle>
      <Txt color="inkSecondary">{line ? strings.network.stepsLive(line) : strings.network.noVehicle}</Txt>
      <View style={styles.steps}>
        {strings.network.steps.map((step, index) => (
          <View key={step} accessible style={styles.step}>
            <Txt token="minutes" color="accent" style={styles.number}>
              {index + 1}
            </Txt>
            <View style={styles.grow}>
              <Txt token="bodyStrong">{step}</Txt>
              {moments[index] ? (
                <Meta>
                  {moments[index]}
                </Meta>
              ) : null}
            </View>
          </View>
        ))}
      </View>
      <Meta>
        {strings.network.delayNote}
      </Meta>

      <View style={styles.links}>
        <Divider />
        <ListRow title={strings.network.learn} detail={strings.learn.intro} onPress={() => router.push('/learn')} />
        <Divider />
        <ListRow title={strings.network.reuse} detail={`${strings.data.api}, ${strings.data.downloads.toLowerCase()}`} onPress={() => router.push('/network/data')} />
        <Divider />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  huge: { fontFamily: fonts.condensedHeavy, fontSize: 88, lineHeight: 88 },
  table: { marginVertical: space.x4 },
  stateRow: { flexDirection: 'row', alignItems: 'center', gap: space.x3, minHeight: 40 },
  stateLabel: { minWidth: 96 },
  track: { flex: 1, height: 14, borderRadius: radius.sign, overflow: 'hidden' },
  fill: { height: '100%' },
  value: { minWidth: 48, textAlign: 'right' },
  steps: { marginVertical: space.x3, gap: space.x3 },
  step: { flexDirection: 'row', gap: space.x3 },
  number: { width: 24 },
  grow: { flex: 1 },
  links: { marginTop: space.x5 },
});
