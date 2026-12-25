import type { Route } from '@/models/route';
import type { Itinerary } from '@/models/itinerary';
import type { TripPlace } from '@/features/trip';
import { carrierNames } from '@/features/carriers';
import { strings } from '@/i18n';
import { placeName } from '@/i18n/names';
import { platformText } from '@/lib/network';
import type { PrintSheet } from '@/lib/printSheet';
import { formatClock, formatDay, formatDuration } from '@/lib/time';
import { walkInstruction } from '@/lib/transfer';

/** What to read on the way, in the order of the journey. */
export function journeySheet(itinerary: Itinerary, ends: { from: TripPlace; to: TripPlace } | null, routes: ReadonlyMap<string, Route>, now: number): PrintSheet {
  const { legs, departure, arrival, transfers } = itinerary;
  const rows = legs.map((leg, index) => {
    if (leg.mode === 'walk') return { time: formatClock(leg.departure), text: walkInstruction(legs, index), details: [] };
    const route = routes.get(leg.routeId ?? '');
    const last = leg.stops[leg.stops.length - 1];
    const down = placeName(leg.to.name ?? last?.name ?? '');
    return {
      time: formatClock(leg.departure),
      text: [placeName(leg.from.name ?? leg.stops[0]?.name ?? ''), platformText(leg.from.platform, leg.mode)].filter(Boolean).join(' · '),
      details: [
        [leg.carrierId && carrierNames([leg.carrierId]), strings.common.line(route?.shortName ?? '?'), strings.vehicle.towards(placeName(leg.headsign ?? route?.longName ?? ''))].filter(Boolean).join(' · '),
        [formatClock(leg.arrival), strings.trip.ride(Math.max(1, leg.stops.length - 1), down), platformText(leg.to.platform, leg.mode)].filter(Boolean).join(' · '),
      ],
    };
  });
  return {
    title: ends ? `${placeName(ends.from.name)} → ${placeName(ends.to.name)}` : strings.trip.detail,
    subtitle: [
      formatDay(departure),
      `${formatClock(departure)} – ${formatClock(arrival)}`,
      formatDuration(arrival - departure),
      transfers === 0 ? strings.trip.direct : strings.trip.transfers(transfers),
    ].join(' · '),
    rows: [...rows, { time: formatClock(arrival), text: strings.trip.arrival, details: ends ? [placeName(ends.to.name)] : [] }],
    notes: [strings.share.printed(`${formatDay(now)}, ${formatClock(now)}`), strings.trip.walking],
  };
}
