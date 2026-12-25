import { View } from 'react-native';
import { useCarrierNames } from '@/features/carriers';
import { strings } from '@/i18n';
import { language } from '@/i18n/language';
import { placeName } from '@/i18n/names';
import { formatNumber } from '@/i18n/formats';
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
  /** Width inside the tile, in points too. */
  wide: number;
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
function Rows<T>({ items, count, room, height, counted, draw }: { items: T[]; count: number; room: number; height: number | ((item: T) => number); counted?: boolean; draw: (item: T) => React.ReactNode }) {
  const { unit } = useLook();
  const heightOf = (item: T) => (typeof height === 'number' ? height : height(item));
  const fitting = (free: number) => {
    let used = 0;
    const end = items.findIndex((item) => (used += heightOf(item)) > free);
    return end < 0 ? items.length : end;
  };
  const all = fitting(room);
  // The last place says how many are missing.
  const shown = items.slice(0, count > all && !counted ? fitting(room - 40) : all);
  const left = count - shown.length;
  return (
    <View>
      {shown.map((item, index) => (
        <View key={index} style={{ height: heightOf(item) * unit, justifyContent: 'center' }}>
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

interface SignLine {
  title: string;
  detail?: string;
  end?: string;
}
const NAME = 30;
const SIGN = 40;
/** Room for a letter, a little more than the average of the font. */
const LETTER = 0.53;
/** Too long to stand on one line beside its time: it then has two lines, and the time goes under it. */
const isLong = ({ title, end = '' }: SignLine, wide: number) => title.length * NAME * LETTER > wide - SIGN * 2.1 - 18 - (end ? end.length * 32 * LETTER + 18 : 0);
const heightFor = (line: SignLine, wide: number, short: number) => (isLong(line, wide) ? 116 : short);

function SignRow({ route, wide = Infinity, title, detail, end }: SignLine & { route: Route | undefined; wide?: number }) {
  const { unit } = useLook();
  const long = isLong({ title, end }, wide);
  const time = end ? (
    <Say size={long ? 28 : 32} font="bold">
      {end}
    </Say>
  ) : null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 * unit }}>
      <BigSign route={route} size={SIGN} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Say size={NAME} font="semibold" lines={long ? 2 : 1}>
          {title}
        </Say>
        {detail || long ? (
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 18 * unit }}>
            <Say size={23} color="inkSecondary" style={{ flex: 1 }}>
              {detail ?? ''}
            </Say>
            {long ? time : null}
          </View>
        ) : null}
      </View>
      {long ? null : time}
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
      <Figure value={formatNumber(found.total)} text={texts.vehicles} />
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
              {formatNumber(vehicles)}
            </Say>
          </View>
        )}
      />
    </>
  );
}

function DelaysTile({ data, routes, room, wide }: TileProps) {
  const { unit, palette } = useLook();
  const found = data.delays;
  if (!found) return null;
  if (found.known === 0) return <Quiet text={texts.noDelay} />;
  const lineOf = (line: (typeof found.lines)[number]): SignLine => ({
    title: placeName(routes.get(line.routeId)?.longName ?? ''),
    detail: texts.lateOf(line.late, line.vehicles),
    end: line.medianDelay >= 60 ? delayText(line.medianDelay) : undefined,
  });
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
              {formatNumber(count)}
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
        height={(line) => heightFor(lineOf(line), wide, 66)}
        draw={(line) => <SignRow route={routes.get(line.routeId)} wide={wide} {...lineOf(line)} />}
      />
    </>
  );
}

function CancelledTile({ data, routes, room, wide }: TileProps) {
  const found = data.cancelled;
  if (!found) return null;
  const lineOf = (trip: (typeof found.items)[number]): SignLine => ({ title: placeName(trip.headsign), detail: placeName(trip.from), end: formatClock(trip.scheduled) });
  return (
    <>
      <Figure value={String(found.count)} text={texts.today(found.count).replace(/^[\d\s\u202f\u00a0.]+/, '')} color={found.count ? 'danger' : 'ok'} />
      {found.items.length === 0 ? <Quiet text={texts.noneCancelled} /> : null}
      <Rows
        items={found.items}
        count={found.items.length}
        room={room - 108}
        height={(trip) => heightFor(lineOf(trip), wide, 66)}
        counted
        draw={(trip) => <SignRow route={routes.get(trip.routeId)} wide={wide} {...lineOf(trip)} />}
      />
    </>
  );
}

function DetoursTile({ data, routes, room, wide }: TileProps) {
  const found = data.detours;
  if (!found) return null;
  if (found.count === 0) return <Quiet text={texts.noDetour} />;
  const lineOf = (detour: (typeof found.items)[number]): SignLine => {
    const names = detour.routeIds.map((id) => routes.get(id)?.shortName ?? '?');
    return {
      title: names.length > 1 ? names.join(', ') : placeName(routes.get(detour.routeIds[0] ?? '')?.longName ?? ''),
      detail: detour.missedStops.length ? texts.missed(detour.missedStops.map(placeName).join(', '), detour.missedCount - detour.missedStops.length) : undefined,
      end: formatClock(detour.since),
    };
  };
  return (
    <Rows
      items={found.items}
      count={found.count}
      room={room}
      height={(detour) => heightFor(lineOf(detour), wide, 70)}
      draw={(detour) => <SignRow route={routes.get(detour.routeIds[0] ?? '')} wide={wide} {...lineOf(detour)} />}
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
            {alert.headers?.[language()] ?? alert.header}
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
        const tile = Math.floor(tileWidth * span + gap * (span - 1));
        return (
          <View
            key={widget}
            style={{ width: tile, height: tileHeight, padding: PADDING * unit, borderRadius: 10 * unit, backgroundColor: palette.raised, overflow: 'hidden' }}
          >
            <View style={{ height: TITLE * unit }}>
              <Say size={32} font="bold">
                {strings.screens.widgetNames[widget][0]}
              </Say>
              <Rule />
            </View>
            {Tile ? <Tile data={data} routes={routes} room={room} wide={tile / unit - 2 * PADDING} /> : <DeparturesView data={data} now={now} trust={trust} height={room * unit} compact />}
          </View>
        );
      })}
    </View>
  );
}
