import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Itinerary, PlanLeg } from '@/models/itinerary';
import { carrierNames } from '@/features/carriers';
import { ModeSummary } from '@/features/ModeSummary';
import { network } from '@/features/network';
import { strings } from '@/i18n';
import { kindName } from '@/lib/network';
import { useStore } from '@/lib/store';
import { formatClock, formatDelay, formatDuration } from '@/lib/time';
import { walkSummary } from '@/lib/transfer';
import { space } from '@/theme/tokens';
import { Divider } from '@/ui/Rows';
import { Pressy } from '@/ui/Pressy';
import { Meta, Txt } from '@/ui/Txt';

export const TIGHT_TRANSFER_SECONDS = 300;

/** At most one word tells a result apart, and only when it is true for it alone. */
export function distinction(items: Itinerary[], index: number): string | null {
  const item = items[index];
  const only = (test: (other: Itinerary) => boolean) => items.every((other, position) => position === index || !test(other));
  if (items.length < 2) return null;
  if (only((other) => other.arrival <= item.arrival)) return strings.trip.fastest;
  if (item.transfers === 0 && only((other) => other.transfers === 0)) return strings.trip.direct;
  if (only((other) => other.walkMeters <= item.walkMeters + 100)) return strings.trip.lessWalk;
  return null;
}

/** Shortest time left between two rides, walk deducted. */
export function tightestTransfer(legs: PlanLeg[]): number | null {
  let tightest: number | null = null;
  let previousArrival: number | null = null;
  for (const leg of legs) {
    if (leg.mode === 'walk') {
      if (previousArrival !== null) previousArrival += leg.arrival - leg.departure;
      continue;
    }
    if (previousArrival !== null) tightest = Math.min(tightest ?? Infinity, leg.departure - previousArrival);
    previousArrival = leg.arrival;
  }
  return tightest;
}

export const ItineraryRow = memo(function ItineraryRow({ itinerary, note, now, onPress }: {
  itinerary: Itinerary;
  note: string | null;
  now: number;
  onPress: (itinerary: Itinerary) => void;
}) {
  const routes = useStore(network, (state) => state.byId);
  const ride = itinerary.legs.find((leg) => leg.mode !== 'walk');
  const wait = itinerary.departure - now;
  const slack = tightestTransfer(itinerary.legs);
  const start = wait < 3600 ? strings.trip.leaveIn(Math.max(0, Math.floor(wait / 60))) : strings.trip.leaveAtTime(formatClock(itinerary.departure));
  const span = `${formatClock(itinerary.departure)} – ${formatClock(itinerary.arrival)}`;
  const duration = formatDuration(itinerary.arrival - itinerary.departure);
  const spoken = itinerary.legs
    .map((leg, index, legs) => (leg.mode === 'walk' ? walkSummary(legs, index) : [kindName(leg.mode), leg.carrierId && carrierNames([leg.carrierId]), strings.common.line(routes.get(leg.routeId ?? '')?.shortName ?? '?')].filter(Boolean).join(' ')))
    .join(', ');
  return (
    <View>
      <Pressy
        onPress={() => onPress(itinerary)}
        accessibilityLabel={[span, duration, spoken, start, ride && formatDelay(ride.delay), note].filter(Boolean).join(', ')}
        style={styles.row}
      >
        <View style={styles.line}>
          <Txt token="minutes" style={styles.grow}>
            {span}
          </Txt>
          <Txt token="bodyStrong">{duration}</Txt>
        </View>
        <ModeSummary legs={itinerary.legs} />
        <Meta>
          {[start, ride && formatDelay(ride.delay), note].filter(Boolean).join(' · ')}
        </Meta>
        {slack !== null && slack < TIGHT_TRANSFER_SECONDS ? (
          <Txt token="label" color="late">
            {strings.trip.tight(Math.max(0, Math.floor(slack / 60)))}
          </Txt>
        ) : null}
      </Pressy>
      <Divider />
    </View>
  );
});

const styles = StyleSheet.create({
  row: { paddingVertical: space.x3, gap: space.x2 },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: space.x3 },
  grow: { flex: 1 },
});
