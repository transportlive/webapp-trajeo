/** What the map screen asks of the stream and of the 3D view. */
import { act, render, renderHook } from '@testing-library/react-native';
import { api } from '@/api';
import { carriers } from '@/features/carriers';
import { pressTarget } from '@/features/map/pressTarget';
import { useVehicleFilter } from '@/features/map/useVehicleFilter';
import { mapDriver } from '@/features/mapDriver';
import { EMPTY_SCENE, scene } from '@/features/mapScene';
import { network } from '@/features/network';
import { preferences } from '@/features/preferences';
import { NO_FILTER } from '@/lib/networkFilter';
import type { LiveFrame, VehicleRecord } from '@/live/frame';
import type { VehicleTracks } from '@/live/tracks';
import { LiveMap } from '@/map/LiveMap';
import type { LiveMapHandle, LiveMapProps } from '@/map/types';
import { EMPTY_COLLECTION } from '@/map/types';
import type { Carrier } from '@/models/carrier';
import type { Route } from '@/models/route';
import { palettes } from '@/theme/tokens';

jest.mock('@maplibre/maplibre-react-native', () => {
  const Part = ({ children }: { children?: React.ReactNode }) => children ?? null;
  return { Camera: Part, GeoJSONSource: Part, Images: Part, Layer: Part, Map: Part };
});
// The picture files only exist per screen density, which jest does not look for.
jest.mock('@/map/pictures', () => ({ pictureAssets: {} }));
jest.mock('@/map/spriteAssets', () => ({ spriteAssets: {} }));

const routes = Array.from({ length: 40 }, (_, index): Route => ({
  index, id: `r${index}`, carrierId: index === 1 ? 'rail' : 'city', shortName: String(index), longName: 'A - B', color: null, textColor: null, type: 3, kind: index === 1 ? 'train' : 'bus',
}));
const vehicle = (handle: number, routeIndex: number): VehicleRecord => ({
  handle, lat: 50.5, lon: 4.5, routeIndex, delay: 0, positionTime: 1000, bearing: 0, speedKmh: null, crowding: 0, atStop: false, stale: false, estimated: false, body: 'unknown',
});
const frame = (vehicles: VehicleRecord[]): LiveFrame => ({ kind: 'snapshot', feedTime: 1000, vehicles, removed: [] });

beforeEach(() => {
  carriers.set({ items: [{ id: 'city', kinds: ['bus'] }, { id: 'rail', kinds: ['train'] }] as Carrier[] });
  network.set({ items: routes, byId: new Map(routes.map((route) => [route.id, route])), at: (index) => routes[index] });
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('the stream while a vehicle is open', () => {
  const picked = { carriers: ['city'], kinds: [] };
  const streamed = async (record: VehicleRecord) => {
    preferences.set({ mapFilter: picked });
    let known: VehicleRecord | null = null;
    jest.spyOn(mapDriver, 'positionOf').mockImplementation(() => known);
    const stream = jest.spyOn(mapDriver, 'setStream');
    await renderHook(() => useVehicleFilter('light', palettes.light));
    // The page of the vehicle opens, the vehicle arrives, then the page asks again twice.
    for (const present of [null, record, record]) {
      known = present;
      await act(async () => scene.set({ selectedVehicle: 9, lines: { ...EMPTY_COLLECTION } }));
    }
    await act(async () => scene.set(EMPTY_SCENE));
    return stream.mock.calls.map(([, filter]) => filter);
  };

  it('stays open to a vehicle that the filter leaves out, until its page is left', async () => {
    expect(await streamed(vehicle(9, 1))).toEqual([picked, NO_FILTER, NO_FILTER, NO_FILTER, picked]);
  });
  it('is narrowed again once the vehicle is known to pass', async () => {
    expect(await streamed(vehicle(9, 0))).toEqual([picked, NO_FILTER, picked, picked, picked]);
  });
});

describe('a press on the map', () => {
  const press = { lat: 50, lon: 5, stopId: 'S', detourId: 'D', vehicles: [1, 2, 3], sections: [7] };
  it('opens a vehicle before a stop, and asks which one only from close', () => {
    jest.spyOn(mapDriver, 'positionOf').mockImplementation((handle) => (handle === 3 ? null : vehicle(handle, 0)));
    expect(pressTarget(press, 8)).toEqual({ kind: 'zoom' });
    expect(pressTarget(press, 14)).toEqual({ kind: 'vehicles', handles: [1, 2] });
    expect(pressTarget({ ...press, vehicles: [3, 2] }, 14)).toEqual({ kind: 'vehicle', handle: 2 });
    expect(pressTarget({ ...press, vehicles: [3] }, 14)).toEqual({ kind: 'stop', stopId: 'S' });
    expect(pressTarget({ ...press, vehicles: [], stopId: null }, 14)).toEqual({ kind: 'detour', id: 'D' });
    expect(pressTarget({ ...press, vehicles: [], stopId: null, detourId: null }, 14)).toEqual({ kind: 'traffic', ids: [7] });
    expect(pressTarget({ ...press, vehicles: [], stopId: null, detourId: null, sections: [] }, 14)).toBeNull();
  });
});

describe('LiveMap', () => {
  it('gives its handle once, not at each render', async () => {
    const attach = jest.fn();
    const nothing = () => {};
    const props: LiveMapProps = {
      mapStyle: { version: 8, sources: {}, layers: [] }, palette: palettes.light, scheme: 'light', three: null, initialView: { center: { lat: 50, lon: 5 }, zoom: 8 }, zone: null, signScale: 1,
      overlays: { lines: EMPTY_COLLECTION, stops: EMPTY_COLLECTION, user: EMPTY_COLLECTION, traffic: EMPTY_COLLECTION }, accessibilityLabel: '1 vehicle',
      onViewChange: nothing, onUserMove: nothing, onCameraStep: nothing, onZoneDrag: nothing, onPress: nothing, onLongPress: nothing,
    };
    const { rerender } = await render(<LiveMap {...props} ref={attach} />);
    await rerender(<LiveMap {...props} ref={attach} accessibilityLabel="2 vehicles" />);
    expect(attach).toHaveBeenCalledTimes(1);
  });
});

describe('streets of the lines in sight', () => {
  const map = { setVehicles: jest.fn(), setVehicles3D: jest.fn(), camera: () => null, moveTo: jest.fn(), jumpTo: jest.fn() } as unknown as LiveMapHandle;
  const { live } = mapDriver as unknown as { live: VehicleTracks };
  let shapes: jest.SpyInstance;
  const asked = () => shapes.mock.calls.map(([ids]) => ids);

  beforeEach(() => {
    jest.useFakeTimers();
    global.WebSocket = class { close() {} } as never;
    shapes = jest.spyOn(api, 'shapes').mockResolvedValue({ items: [] });
    live.apply(frame([vehicle(5, 5)]), 0, true);
    mapDriver.attach(map);
    mapDriver.setView([4, 50, 5, 51], 15);
    mapDriver.setVisible(true);
    // Drops the wait that an earlier test began on the real clock.
    mapDriver.showPast(null, false);
  });
  afterEach(() => {
    mapDriver.showPast(null, false);
    mapDriver.setVisible(false);
    mapDriver.attach(null);
    live.clear();
    live.forgetStreets();
  });

  it('are asked in the flat view too, once', async () => {
    await jest.advanceTimersByTimeAsync(30_000);
    expect(asked()).toEqual([['r5']]);
  });

  it('are not asked for a recording, and asked again when the routes change their numbers', async () => {
    mapDriver.showPast(frame([vehicle(5, 5)]));
    await jest.advanceTimersByTimeAsync(30_000);
    expect(asked()).toEqual([]);
    mapDriver.showPast(null, false);
    await jest.advanceTimersByTimeAsync(30_000);
    network.set({ items: routes, byId: new Map(), at: (index) => routes[index + 1] });
    await jest.advanceTimersByTimeAsync(30_000);
    expect(asked()).toEqual([['r5'], ['r6']]);
  });
});
