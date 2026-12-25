import { View } from 'react-native';
import { useCarrierNames } from '@/features/carriers';
import { strings } from '@/i18n';
import { columnsFor } from '@/lib/display';
import type { Trust } from '@/lib/display';
import { formatShare } from '@/lib/statistics';
import { delayText } from '@/lib/stats';
import { formatClock, formatIsoDay } from '@/lib/time';
import type { BoardData, BoardWidget } from '@/models/board';
import type { Route } from '@/models/route';
import type { Palette } from '@/theme/tokens';
import { DeparturesView } from './DeparturesView';
import { BigSign, Rule, Say, useLook } from './kit';

const texts = strings.display;
const TITLE = 52;
const GAP = 28;
const PADDING = 26;
const ORDER: BoardWidget[] = ['vehicles', 'delays', 'cancelled', 'detours', 'alerts', 'departures', 'punctuality'];

interface TileProps {
  data: BoardData;
  routes: Map<string, Route>;
  /** Room under the title, in points of the design. */
  room: number;
}

/** A figure large enough for the back of a room, then what it is. */
function Figure({ value, text, color = 'ink' }: { value: string; text: string; color?: keyof Palette }) {
  const { unit } = useLook();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 16 * unit }}>
      <Say size={92} font="condensedHeavy" color={color}>
        {value}
      </Say>
      <Say size={30} color="inkSecondary" style={{ flexShrink: 1 }}>
        {text}
      </Say>
    </View>
  );
}

function Quiet({ text }: { text: string }) {
  return (
    <Say size={30} color="inkSecondary" lines={2}>
      {text}
    </Say>
  );
}

/** Rows of a list, as many as fit. What is left out is told, unless a figure above already gives the total. */
function Rows<T>({ items, count, room, height, counted, draw }: { items: T[]; count: number; room: number; height: number; counted?: boolean; draw: (item: T) => React.ReactNode }) {
  const { unit } = useLook();
  const all = Math.floor(room / height);
  // The last place says how many are missing.
  const shown = items.slice(0, count > all && !counted ? Math.max(0, Math.floor((room - 40) / height)) : all);
  const left = count - shown.length;
  return (
    <View>
      {shown.map((item, index) => (
        <View key={index} style={{ height: height * unit, justifyContent: 'center' }}>
          {draw(item)}
        </View>
      ))}
      {left > 0 && !counted && shown.length > 0 ? (
        <Say size={26} color="inkSecondary">
          {texts.more(left)}
        </Say>
      ) : null}
    </View>
  );
}

function SignRow({ route, title, detail, end }: { route: Route | undefined; title: string; detail?: string; end?: string }) {
  const { unit } = useLook();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 * unit }}>
      <BigSign route={route} size={40} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Say size={30} font="semibold">
          {title}
        </Say>
        {detail ? (
          <Say size={23} color="inkSecondary">
            {detail}
          </Say>
        ) : null}
      </View>
      {end ? (
        <Say size={32} font="bold">
          {end}
        </Say>
      ) : null}
    </View>
  );
}

function VehiclesTile({ data, room }: TileProps) {
  const carrierNames = useCarrierNames();
  const found = data.vehicles;
  if (!found) return null;
  const notes = [found.near === null ? '' : found.near === found.total ? texts.allNear : texts.near(found.near), found.estimated ? texts.estimated(found.estimated) : ''].filter(Boolean).join(' · ');
  return (
    <>
      <Figure value={found.total.toLocaleString('fr-BE')} text={texts.vehicles} />
      {notes ? <Quiet text={notes} /> : null}
      <Rows
        items={found.byCarrier}
        count={found.byCarrier.length}
        room={room - 108 - (notes ? 40 : 0)}
        height={46}
        draw={({ carrierId, vehicles }) => (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Say size={30}>{carrierNames([carrierId])}</Say>
            <Say size={30} font="bold">
              {vehicles.toLocaleString('fr-BE')}
            </Say>
          </View>
        )}
      />
    </>
  );
}

function DelaysTile({ data, routes, room }: TileProps) {
  const { unit, palette } = useLook();
  const found = data.delays;
  if (!found) return null;
  if (found.known === 0) return <Quiet text={texts.noDelay} />;
  const parts: [string, number, keyof Palette][] = [
    [texts.early, found.early, 'early'],
    [texts.onTime, found.onTime, 'ok'],
    [texts.late, found.late, 'late'],
    [texts.veryLate, found.veryLate, 'danger'],
  ];
  return (
    <>
      <View style={{ flexDirection: 'row', height: 22 * unit, gap: 3 * unit, marginVertical: 10 * unit }}>
        {parts.map(([name, count, color]) => (count ? <View key={name} style={{ flex: count, backgroundColor: palette[color] }} /> : null))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 * unit }}>
        {parts.map(([name, count, color]) => (
          <View key={name} style={{ flexShrink: 1 }}>
            <Say size={50} font="condensedHeavy" color={color}>
              {count.toLocaleString('fr-BE')}
            </Say>
            <Say size={23} color="inkSecondary">
              {name}
            </Say>
          </View>
        ))}
      </View>
      <View style={{ height: 12 * unit }} />
      <Rows
        items={found.lines}
        count={found.lines.length}
        room={room - 152}
        height={66}
        draw={(line) => <SignRow route={routes.get(line.routeId)} title={routes.get(line.routeId)?.longName ?? ''} detail={texts.lateOf(line.late, line.vehicles)} end={line.medianDelay >= 60 ? delayText(line.medianDelay) : undefined} />}
      />
    </>
  );
}

function CancelledTile({ data, routes, room }: TileProps) {
  const found = data.cancelled;
  if (!found) return null;
  return (
    <>
      <Figure value={String(found.count)} text={texts.today(found.count).replace(/^[\d\s\u202f\u00a0.]+/, '')} color={found.count ? 'danger' : 'ok'} />
      {found.items.length === 0 ? <Quiet text={texts.noneCancelled} /> : null}
      <Rows
        items={found.items}
        count={found.items.length}
        room={room - 108}
        height={66}
        counted
        draw={(trip) => <SignRow route={routes.get(trip.routeId)} title={trip.headsign} detail={trip.from} end={formatClock(trip.scheduled)} />}
      />
    </>
  );
}

function DetoursTile({ data, routes, room }: TileProps) {
  const found = data.detours;
  if (!found) return null;
  if (found.count === 0) return <Quiet text={texts.noDetour} />;
  return (
    <Rows
      items={found.items}
      count={found.count}
      room={room}
      height={70}
      draw={(detour) => {
        const names = detour.routeIds.map((id) => routes.get(id)?.shortName ?? '?');
        const route = routes.get(detour.routeIds[0] ?? '');
        return (
          <SignRow
            route={route}
            title={names.length > 1 ? names.join(', ') : (route?.longName ?? '')}
            detail={detour.missedStops.length ? texts.missed(detour.missedStops.join(', '), detour.missedCount - detour.missedStops.length) : undefined}
            end={formatClock(detour.since)}
          />
        );
      }}
    />
  );
}

function AlertsTile({ data, routes, room }: TileProps) {
  const carrierNames = useCarrierNames();
  const found = data.alerts;
  if (!found) return null;
  if (found.count === 0) return <Quiet text={texts.noAlert} />;
  return (
    <Rows
      items={found.items}
      count={found.count}
      room={room}
      height={104}
      draw={(alert) => (
        <>
          <Say size={28} font="semibold" lines={2}>
            {alert.header}
          </Say>
          <Say size={23} color="inkSecondary">
            {[carrierNames([alert.carrierId]), ...alert.routeIds.map((id) => routes.get(id)?.shortName ?? '')].filter(Boolean).join(' · ')}
          </Say>
        </>
      )}
    />
  );
}

function PunctualityTile({ data, routes, room }: TileProps) {
  const carrierNames = useCarrierNames();
  const found = data.punctuality;
  if (!found) return null;
  const [first] = found;
  if (!first) return <Quiet text={texts.noPunctuality} />;
  return (
    <>
      <Quiet text={texts.week(formatIsoDay(first.from), formatIsoDay(first.to))} />
      <Rows
        items={found}
        count={found.length}
        room={room - 40}
        height={66}
        draw={({ carrierId, routeId, onTimeShare, medianDelay }) => {
          const share = onTimeShare === null ? strings.stats.tooFewShort : `${formatShare(onTimeShare)} ${texts.onTime.toLowerCase()}`;
          const detail = medianDelay === null ? undefined : texts.median(delayText(medianDelay));
          if (routeId) return <SignRow route={routes.get(routeId)} title={share} detail={detail} />;
          return (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Say size={32} font="semibold">
                {carrierNames(carrierId ? [carrierId] : [])}
              </Say>
              <Say size={32} font="bold">
                {share}
              </Say>
            </View>
          );
        }}
      />
    </>
  );
}

const TILES: Record<Exclude<BoardWidget, 'departures'>, (props: TileProps) => React.ReactNode> = {
  vehicles: VehiclesTile,
  delays: DelaysTile,
  cancelled: CancelledTile,
  detours: DetoursTile,
  alerts: AlertsTile,
  punctuality: PunctualityTile,
};

/** One tile for each part, all of the same size, without anything to scroll. */
export function WatchView({ data, now, trust, width, height }: { data: BoardData; now: number; trust: Trust; width: number; height: number }) {
  const look = useLook();
  const { unit, palette } = look;
  const widgets = ORDER.filter((widget) => data[widget] !== undefined);
  const columns = columnsFor(widgets.length, look);
  const rows = Math.ceil(widgets.length / columns);
  const gap = GAP * unit;
  const tileHeight = (height - gap * (rows - 1)) / rows;
  const tileWidth = (width - gap * (columns - 1)) / columns;
  const routes = new Map(data.lines.map((route) => [route.id, route]));
  const room = tileHeight / unit - TITLE - 2 * PADDING;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
      {widgets.map((widget, index) => {
        const Tile = widget === 'departures' ? null : TILES[widget];
        // The last one takes the room that is left on its line.
        const span = index === widgets.length - 1 ? columns - (index % columns) : 1;
        return (
          <View
            key={widget}
            style={{ width: Math.floor(tileWidth * span + gap * (span - 1)), height: tileHeight, padding: PADDING * unit, borderRadius: 10 * unit, backgroundColor: palette.raised, overflow: 'hidden' }}
          >
            <View style={{ height: TITLE * unit }}>
              <Say size={32} font="bold">
                {strings.screens.widgetNames[widget][0]}
              </Say>
              <Rule />
            </View>
            {Tile ? <Tile data={data} routes={routes} room={room} /> : <DeparturesView data={data} now={now} trust={trust} height={room * unit} compact />}
          </View>
        );
      })}
    </View>
  );
}
