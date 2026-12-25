import { View } from 'react-native';
import { strings } from '@/i18n';
import { placeName } from '@/i18n/names';
import { departuresAt, namedStops } from '@/lib/display';
import type { Trust } from '@/lib/display';
import { kindOfRoute, platformText } from '@/lib/network';
import { delayState, formatClock, formatDelay, formatDeparture, formatDistance } from '@/lib/time';
import type { BoardData } from '@/models/board';
import type { Departure } from '@/models/departure';
import type { Route } from '@/models/route';
import type { Palette } from '@/theme/tokens';
import { BigSign, Rule, Say, useLook } from './kit';

const texts = strings.display;
const ROW = 104;
const HEAD = 44;

function stateOf({ cancelled, expected, scheduled }: Departure): { text: string; color: keyof Palette } {
  if (cancelled) return { text: texts.cancelled, color: 'danger' };
  const gap = expected === null ? null : expected - scheduled;
  const state = delayState(gap);
  const color = state === 'late' || state === 'veryLate' ? 'late' : state === 'early' ? 'early' : state === 'onTime' ? 'ok' : 'inkSecondary';
  return { text: formatDelay(gap), color };
}

function Row({ departure, route, stop, now, compact }: {
  departure: Departure;
  route: Route | undefined;
  stop: { name: string; distanceMeters: number | null } | undefined;
  now: number;
  compact: boolean;
}) {
  const { unit } = useLook();
  const { text, color } = stateOf(departure);
  const at = departure.expected ?? departure.scheduled;
  const moved = !departure.cancelled && departure.expected !== null && !['onTime', 'unknown'].includes(delayState(departure.expected - departure.scheduled));
  const detail = [stop && placeName(stop.name), stop && stop.distanceMeters !== null && formatDistance(stop.distanceMeters), platformText(departure.platform, kindOfRoute(route))].filter(Boolean).join(' · ');
  const status = (
    <Say size={compact ? 26 : 32} font="semibold" color={color}>
      {text}
    </Say>
  );
  return (
    <View style={{ height: ROW * unit, flexDirection: 'row', alignItems: 'center', gap: 28 * unit }}>
      <BigSign route={route} size={compact ? 54 : 64} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Say size={detail ? 42 : 48} font="semibold">
          {placeName(departure.headsign ?? route?.longName ?? '')}
        </Say>
        {detail ? (
          <Say size={26} color="inkSecondary">
            {detail}
          </Say>
        ) : null}
      </View>
      {compact ? null : <View style={{ width: 340 * unit }}>{status}</View>}
      <View style={{ width: (compact ? 250 : 260) * unit, alignItems: 'flex-end' }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 14 * unit }}>
          {moved && !compact ? (
            <Say size={28} color="inkSecondary" style={{ textDecorationLine: 'line-through' }}>
              {formatClock(departure.scheduled)}
            </Say>
          ) : null}
          <Say size={compact ? 48 : 56} font="bold" style={departure.cancelled ? { textDecorationLine: 'line-through' } : undefined}>
            {departure.cancelled ? formatClock(departure.scheduled) : formatDeparture(at, now)}
          </Say>
        </View>
        {compact ? status : null}
      </View>
    </View>
  );
}

/** As many departures as there is room for, the next one first. `height` is in pixels. */
export function DeparturesView({ data, now, trust, height, compact }: { data: BoardData; now: number; trust: Trust; height: number; compact?: boolean }) {
  const { unit, portrait } = useLook();
  const small = compact || portrait;
  const list = departuresAt(data.departures ?? [], now, trust);
  const stops = namedStops(data);
  const routes = new Map(data.lines.map((route) => [route.id, route]));
  const room = Math.max(1, Math.floor((height / unit - (compact ? 0 : HEAD)) / (ROW + 2)));
  if (list.length === 0) {
    return (
      <Say size={small ? 30 : 44} color="inkSecondary" lines={3} style={{ marginTop: (small ? 12 : 60) * unit }}>
        {trust === 'timetable' ? texts.exhausted : texts.none}
      </Say>
    );
  }
  return (
    <View>
      {compact ? null : (
        <View style={{ height: HEAD * unit, flexDirection: 'row', alignItems: 'center', gap: 28 * unit }}>
          <View style={{ width: (small ? 113 : 134) * unit }}>
            <Say size={26} color="inkSecondary">
              {texts.line}
            </Say>
          </View>
          <View style={{ flex: 1 }}>
            <Say size={26} color="inkSecondary">
              {texts.direction}
            </Say>
          </View>
          <Say size={26} color="inkSecondary">
            {texts.departure}
          </Say>
        </View>
      )}
      {list.slice(0, room).map((departure, index) => (
        <View key={`${departure.tripId}/${departure.stopId}/${departure.scheduled}/${index}`}>
          {compact && index === 0 ? null : <Rule />}
          <Row departure={departure} route={routes.get(departure.routeId)} stop={stops.get(departure.stopId)} now={now} compact={small} />
        </View>
      ))}
    </View>
  );
}
