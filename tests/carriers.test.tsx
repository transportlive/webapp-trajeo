import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { encodeFrame } from '../tools/mock/frames';
import { api } from '@/api';
import type { Carrier, CarrierStatus } from '@/models/carrier';
import type { Departure } from '@/models/departure';
import type { PlanLeg } from '@/models/itinerary';
import type { Route } from '@/models/route';
import type { VehicleKind } from '@/models/vehicle';
import { WidgetBlock } from '@/features/board/WidgetBlock';
import { carriers, loadCarriers } from '@/features/carriers';
import { CarrierStatusList } from '@/features/CarrierStatusList';
import type { Follow } from '@/features/follows';
import { follows } from '@/features/follows';
import { migrateStoredIds } from '@/features/idMigration';
import { ModeSummary } from '@/features/ModeSummary';
import { network } from '@/features/network';
import { NetworkFilterChips } from '@/features/NetworkFilterChips';
import { learning, localBadges, preferences } from '@/features/preferences';
import { strings } from '@/i18n';
import type { NetworkFilter } from '@/lib/networkFilter';
import { NO_FILTER, kindsOf, passes, toggled, usableFilter } from '@/lib/networkFilter';
import { kindOfRoute, platformText } from '@/lib/network';
import { LiveConnection } from '@/live/connection';
import { VehicleFeatures } from '@/live/features';
import type { VehicleRecord } from '@/live/frame';
import { VehicleTracks } from '@/live/tracks';
import { drawSprites } from '@/map/sprites';
import { contrastRatio, getBadgeColors } from '@/theme/signColors';
import { palettes } from '@/theme/tokens';
import { CarrierBadge } from '@/features/transit/CarrierBadge';
import { DepartureRow } from '@/features/transit/DepartureRow';

const carrier = (id: string, kinds: VehicleKind[], patch: Partial<Carrier> = {}): Carrier => ({
  id,
  name: `${id} network`,
  shortName: id.toUpperCase(),
  color: '0069B4',
  textColor: 'FFFFFF',
  region: 'Somewhere',
  kinds,
  website: 'https://example.org',
  languages: ['fr'],
  capabilities: { positions: 'measured', delays: true, alerts: true, crowding: true, body: true },
  attribution: { text: `Source: ${id}`, url: 'https://example.org', license: 'CC BY 4.0' },
  available: true,
  ...patch,
});
const rail = carrier('rail', ['train'], { capabilities: { positions: 'estimated', delays: true, alerts: true, crowding: false, body: false } });
const city = carrier('city', ['bus', 'metro', 'tram']);
/** Nothing in the app knows this name, its colours are missing and one of its kinds is new. */
const fifth = carrier('zeppelin', ['airship' as VehicleKind, 'bus'], { color: null, textColor: null });

const route = (patch: Partial<Route>): Route => ({ index: 0, id: 'city:1', carrierId: 'city', shortName: '1', longName: 'A - B', color: 'FFCD00', textColor: '000000', type: 3, kind: 'bus', ...patch });
const trainRoute = route({ index: 1, id: 'rail:ic', carrierId: 'rail', shortName: 'IC', longName: 'Namur - Bruxelles', type: 2, kind: 'train' });
const metroRoute = route({ index: 2, id: 'city:m1', shortName: 'M1', type: 1, kind: 'metro' });
const all = [route({}), trainRoute, metroRoute];

const setCarriers = (items: Carrier[]) => carriers.set({ items, byId: new Map(items.map((item) => [item.id, item])) });
beforeEach(() => {
  setCarriers([rail, city]);
  network.set({ items: all, byId: new Map(all.map((item) => [item.id, item])) });
});

const record = (patch: Partial<VehicleRecord>): VehicleRecord => ({
  handle: 1, lat: 50, lon: 5, routeIndex: 0, delay: 0, positionTime: 1000, bearing: 0, speedKmh: null, crowding: 0, atStop: false, stale: false, estimated: false, body: 'unknown', ...patch,
});
function drawn(records: VehicleRecord[], filter: NetworkFilter = NO_FILTER, selected: number | null = null) {
  const tracks = new VehicleTracks();
  tracks.apply({ kind: 'snapshot', feedTime: 1000, vehicles: records, removed: [] }, 0, false);
  return new VehicleFeatures().build(tracks, {
    routeAt: (index) => all[index], scheme: 'light', palette: palettes.light, selected, focusRouteId: null, lateOnly: false, onlyRoutes: null, filter, now: 1000,
  }).features;
}

describe('filter by carrier and kind', () => {
  it('lets everything through when nothing is picked, a line without a carrier included', () => {
    expect(passes(NO_FILTER, undefined)).toBe(true);
    expect(passes({ carriers: ['rail'], kinds: [] }, trainRoute)).toBe(true);
    expect(passes({ carriers: ['rail'], kinds: [] }, metroRoute)).toBe(false);
    expect(passes({ carriers: ['city'], kinds: ['metro'] }, metroRoute)).toBe(true);
    expect(passes({ carriers: [], kinds: ['metro'] }, undefined)).toBe(false);
  });

  it('turns "all of them" back into no choice, so that a new carrier is not left out', () => {
    expect(toggled(['a'], 'b', ['a', 'b'])).toEqual([]);
    expect(toggled([], 'b', ['a', 'b', 'c'])).toEqual(['b']);
    expect(toggled(['b'], 'b', ['a', 'b', 'c'])).toEqual([]);
  });

  it('forgets a carrier that left, as the server would refuse it', () => {
    expect(usableFilter({ carriers: ['gone', 'rail'], kinds: ['tram'] }, [rail])).toEqual({ carriers: ['rail'], kinds: [] });
    // Not loaded yet is not the same as gone.
    expect(usableFilter({ carriers: ['rail'], kinds: [] }, [])).toEqual({ carriers: ['rail'], kinds: [] });
  });

  it('hides the others on the map, but never the vehicle that is open', () => {
    const records = [record({ handle: 1 }), record({ handle: 2, routeIndex: 1 }), record({ handle: 3, routeIndex: 2 })];
    const ids = (filter: NetworkFilter, selected?: number) => drawn(records, filter, selected).map(({ properties }) => properties!.n);
    expect(ids(NO_FILTER)).toHaveLength(3);
    expect(ids({ carriers: ['rail'], kinds: [] })).toEqual(['IC']);
    expect(ids({ carriers: ['rail'], kinds: [] }, 3).sort()).toEqual(['IC', 'M1']);
  });

  it('is sent with the subscription, and only when there is a choice', () => {
    const sent: string[] = [];
    const socket = { readyState: 0, send: (text: string) => sent.push(text), close: () => {}, onopen: null as (() => void) | null };
    const connection = new LiveConnection({ url: 'ws://x', onFrame: () => {}, onState: () => {}, createSocket: () => socket as unknown as WebSocket });
    connection.setView([4, 50, 5, 51], null, { carriers: ['rail'], kinds: ['train'] });
    connection.start();
    socket.readyState = 1;
    socket.onopen?.();
    expect(JSON.parse(sent[0])).toMatchObject({ type: 'subscribe', carriers: ['rail'], kinds: ['train'] });
    // Same place, other choice: it must be asked again.
    connection.setView([4, 50, 5, 51], null, NO_FILTER);
    connection.setView([4, 50, 5, 51], ['x'], NO_FILTER);
    connection.stop();
    for (const text of sent.slice(1)) expect(Object.keys(JSON.parse(text))).not.toContain('carriers');
  });
});

describe('estimated positions', () => {
  it('differ by a sign, a hollow shape and a lighter tone', () => {
    const [measured] = drawn([record({})]);
    const [estimated] = drawn([record({ estimated: true })]);
    expect(measured.properties).toMatchObject({ n: '1', w: 'wedge', e: 0 });
    expect(estimated.properties).toMatchObject({ n: '~1', w: 'wedge-open', e: 1 });
    expect(estimated.properties!.a).toBeLessThan(measured.properties!.a);
    // Same colour: it is not the colour that tells.
    expect(estimated.properties!.c).toBe(measured.properties!.c);
  });

  it('have a sprite for every shape', () => {
    const sprites = Object.keys(drawSprites());
    for (const name of ['wedge-open', 'wedge-late-open', 'dot-open', 'diamond-open', 'ring-dashed']) expect(sprites).toContain(name);
    for (const patch of [{ bearing: null }, { delay: 900 }, {}]) expect(sprites).toContain(drawn([record({ estimated: true, ...patch })])[0].properties!.w);
  });

  it('survive the binary frame', () => {
    const bytes = encodeFrame({ kind: 'snapshot', feedTime: 1, removed: [], vehicles: [record({ estimated: true })] });
    expect(new DataView(bytes).getUint8(12 + 23) & 16).toBe(16);
  });
});

describe('trains', () => {
  const departure: Departure = {
    routeId: 'rail:ic', carrierId: 'rail', tripId: null, headsign: 'Arlon', scheduled: 1000, expected: 1300, cancelled: false, live: true, vehicleHandle: null, stopId: 's', platform: '4', source: 'operator',
  };

  it('are known by their type on a server that gives no kind', () => {
    expect(kindOfRoute({ type: 2 })).toBe('train');
    expect(drawn([record({ routeIndex: 1 })])[0].properties!.i).toBe('picture-train');
  });

  it('leave from a track, the others from a platform', () => {
    expect(platformText('4', 'train')).toBe('Voie 4');
    expect(platformText('B', 'bus')).toBe('Quai B');
    expect(platformText(null, 'train')).toBeNull();
  });

  it('show and speak the track and where the time comes from', async () => {
    await render(<DepartureRow departure={departure} now={1000} showSource onPress={() => {}} />);
    expect(screen.getByText('Voie 4 · heure annoncée par RAIL')).toBeTruthy();
    expect(screen.getByRole('button').props.accessibilityLabel).toContain('Voie 4');
    await render(<DepartureRow departure={{ ...departure, source: 'computed', platform: null }} now={1000} showSource onPress={() => {}} />);
    expect(screen.getByText(strings.stop.source.computed)).toBeTruthy();
  });
});

describe('a trip over two networks', () => {
  const place = { lat: 50, lon: 4 };
  const ride = (routeId: string, carrierId: string, mode: VehicleKind): PlanLeg => ({ mode, routeId, carrierId, from: place, to: place, departure: 0, arrival: 600, stops: [], shape: null });
  const walk: PlanLeg = { mode: 'walk', from: place, to: place, departure: 0, arrival: 120, stops: [], shape: null };

  it('names each carrier once, where it takes over', async () => {
    await render(<ModeSummary legs={[walk, ride('rail:ic', 'rail', 'train'), walk, ride('city:m1', 'city', 'metro'), ride('city:1', 'city', 'bus')]} />);
    expect(screen.getAllByText('RAIL')).toHaveLength(1);
    expect(screen.getAllByText('CITY')).toHaveLength(1);
    for (const line of ['IC', 'M1', '1']) expect(screen.getByText(line)).toBeTruthy();
  });
});

describe('a carrier that the app has never heard of', () => {
  beforeEach(() => setCarriers([rail, city, fifth]));

  it('gets its badge, readable without any colour from the server', async () => {
    await render(<CarrierBadge carrierId="zeppelin" />);
    expect(screen.getByText('ZEPPELIN')).toBeTruthy();
    for (const pair of [[null, null], ['FFDD00', 'FFFFFF'], ['#777777', '#777777'], ['nonsense', '000000']] as [string | null, string | null][]) {
      const { background, text } = getBadgeColors(...pair);
      expect(contrastRatio(background, text)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('is in the filter with its kinds, even a new one', async () => {
    const onChange = jest.fn();
    expect(kindsOf([city, fifth])).toEqual(['metro', 'tram', 'bus', 'airship']);
    await render(<NetworkFilterChips filter={NO_FILTER} onChange={onChange} />);
    expect(screen.getByText(strings.anyVehicle)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('zeppelin network'));
    expect(onChange).toHaveBeenCalledWith({ carriers: ['zeppelin'], kinds: [] });
  });

  it('counts for the badge of all networks', () => {
    const owner = (id: string) => id.split('/')[0];
    const state = { readPages: [], discovered: ['rail/1', 'city/1'] };
    expect(localBadges(state, owner, ['rail', 'city'])).toContain('every_network');
    expect(localBadges(state, owner, ['rail', 'city', 'zeppelin'])).not.toContain('every_network');
  });

  it('is kept on the device for the next start', async () => {
    const headers = new Headers({ ETag: '"1"' });
    jest.spyOn(api, 'carriers').mockResolvedValue({ body: { items: [fifth] }, headers } as Awaited<ReturnType<typeof api.carriers>>);
    await loadCarriers();
    expect(carriers.get().byId.has('zeppelin')).toBe(true);
    expect(await AsyncStorage.getItem('navibee.carriers')).toContain('zeppelin');
  });
});

describe('a block about a carrier that publishes no delays', () => {
  it('names the carrier instead of showing an empty figure', async () => {
    const widget = { id: 'w', type: 'routePunctuality', params: { routeId: 'city:1' } } as const;
    await render(<WidgetBlock widget={widget} result={{ ...widget, coverage: null, available: false, sample: 0, data: null }} period="30d" loading={false} />);
    expect(screen.getByText(strings.board.unavailable('CITY'))).toBeTruthy();
    expect(screen.queryByText(strings.board.missing.routePunctuality(0))).toBeNull();
  });
});

describe('a silent carrier', () => {
  it('says so, and the others keep their figures', async () => {
    const status = (id: string, fresh: boolean, vehicles: number): CarrierStatus => ({
      id, available: true, feeds: [{ kind: 'positions', feedTime: 1_798_054_610, fresh }, { kind: 'alerts', feedTime: 1_798_054_610, fresh: true }], vehicles,
    });
    jest.spyOn(api, 'carrier').mockImplementation(async (id: string) => (id === 'rail' ? status('rail', false, 0) : status('city', true, 128)));
    await render(<CarrierStatusList />);
    expect(await screen.findByText(/aucune donnée reçue depuis/)).toBeTruthy();
    expect(screen.getAllByText(/aucune donnée reçue/)).toHaveLength(1);
    expect(screen.getByText('128')).toBeTruthy();
  });
});

describe('ids kept from before there were several carriers', () => {
  it('are renamed once the server speaks the new ones', async () => {
    await Promise.all([follows.ready, learning.ready, preferences.ready]);
    follows.set({ items: [{ kind: 'route', id: 'H2133', name: 'x' } as Follow], removed: ['stop/abc'] });
    learning.set({ discovered: ['H2133', 'tec:N1'] });
    await migrateStoredIds([route({ id: 'H2133' })]);
    expect(follows.get().items[0].id).toBe('H2133');
    await migrateStoredIds([route({ id: 'tec:H2133' })]);
    expect(follows.get().items[0].id).toBe('tec:H2133');
    expect(follows.get().removed).toEqual(['stop/tec:abc']);
    expect(learning.get().discovered).toEqual(['tec:H2133', 'tec:N1']);
  });
});
