import type { VehicleRecord } from '@/live/frame';
import { Streets } from '@/live/streets';
import { VehicleTracks } from '@/live/tracks';
import type { Route } from '@/models/route';

const vehicle = (handle: number, routeIndex: number, lon: number): VehicleRecord => ({
  handle, lat: 50, lon, routeIndex, delay: 0, positionTime: 1000, bearing: 90, speedKmh: null, crowding: 0, atStop: false, stale: false, estimated: false, body: 'unknown',
});
const routeAt = (index: number) => ({ index, id: `r${index}` }) as Route;
const view = { bbox: [4.9, 49.9, 5.1, 50.1] as [number, number, number, number], zoom: 14 };
/** From 50 N 5 E, one hundredth of a degree to the east. */
const way = '_sdpH_qo]?o}@';

function setup(count = 1) {
  const tracks = new VehicleTracks();
  const vehicles = Array.from({ length: count }, (_, i) => vehicle(i, i, 5));
  tracks.apply({ kind: 'snapshot', feedTime: 1000, vehicles: [...vehicles, vehicle(999, 999, 6)], removed: [] }, 0, true);
  return tracks;
}

describe('Streets', () => {
  it('asks once for the lines in sight, and lays their vehicles on them', async () => {
    const tracks = setup();
    const ask = jest.fn(async (ids: string[]) => ({ items: ids.map((routeId) => ({ routeId, shapes: [way] })) }));
    const streets = new Streets(ask);
    expect(await streets.load(tracks, { ...view, zoom: 10 }, routeAt, 0)).toBe(false);
    expect(await streets.load(tracks, view, routeAt, 0)).toBe(true);
    expect(await streets.load(tracks, view, routeAt, 1)).toBe(false);
    expect(ask.mock.calls).toEqual([[['r0']]]);
    expect(tracks.tracks.get(0)!.along).not.toBeNull();
  });

  it('asks twenty lines at a time, and not again for one without a way', async () => {
    const tracks = setup(25);
    const ask = jest.fn(async () => ({ items: [] }));
    const streets = new Streets(ask);
    for (let i = 0; i < 4; i++) await streets.load(tracks, view, routeAt, i);
    expect((ask.mock.calls as unknown as string[][][]).map(([ids]) => ids.length)).toEqual([20, 5]);
  });

  it('waits after a failure', async () => {
    const tracks = setup();
    const ask = jest.fn(async () => Promise.reject(new Error('down')));
    const streets = new Streets(ask);
    for (const now of [0, 10_000, 31_000]) expect(await streets.load(tracks, view, routeAt, now)).toBe(false);
    expect(ask).toHaveBeenCalledTimes(2);
  });
});
