/** The movement of a vehicle follows the pace of its fixes, whatever it is. */
import { distanceMeters } from '@/lib/geo';
import type { VehicleRecord } from '@/live/frame';
import { VehicleFeatures } from '@/live/features';
import { VehicleTracks } from '@/live/tracks';
import { NO_FILTER } from '@/lib/networkFilter';
import { palettes } from '@/theme/tokens';

const START = 1_000_000;
const STEP_MS = 50;
const METERS_PER_DEGREE = 111_195;
const record = (patch: Partial<VehicleRecord>): VehicleRecord => ({
  handle: 1, lat: 50, lon: 5, routeIndex: 0, delay: 0, positionTime: START, bearing: null, speedKmh: null, crowding: 0, atStop: false, stale: false, estimated: false, body: 'unknown', ...patch,
});
/** As on the wire: whole seconds, and five decimals. */
const fixAt = (seconds: number, speed: number) => record({ positionTime: START + seconds, lat: Math.round((50 + (seconds * speed) / METERS_PER_DEGREE) * 1e5) / 1e5 });

/** Drives north at a steady speed. `waits` are the seconds between two fixes; each one arrives up to a tenth late. */
function drive(waits: number[], speed = 10) {
  const tracks = new VehicleTracks();
  tracks.apply({ kind: 'snapshot', feedTime: START, vehicles: [fixAt(0, speed)], removed: [] }, 0, true);
  const track = tracks.tracks.get(1)!;
  const shown: { second: number; speed: number; behind: number }[] = [];
  const arrivals = waits.reduce<{ seconds: number; ms: number }[]>((list, wait, index) => {
    const seconds = (list.at(-1)?.seconds ?? 0) + wait;
    return [...list, { seconds, ms: (seconds + (index % 3) * 0.05 * Math.min(wait, 10)) * 1000 }];
  }, []);
  let last = track.lat;
  let next = 0;
  for (let ms = STEP_MS; next < arrivals.length; ms += STEP_MS) {
    if (ms >= arrivals[next].ms) {
      tracks.apply({ kind: 'delta', feedTime: START, vehicles: [fixAt(arrivals[next].seconds, speed)], removed: [] }, ms, true);
      next++;
    }
    tracks.sample(ms);
    const moved = distanceMeters(last, 5, track.lat, 5);
    expect(track.lat).toBeGreaterThanOrEqual(last);
    expect(track.lat).toBeLessThanOrEqual(track.record.lat);
    shown.push({ second: ms / 1000, speed: moved / (STEP_MS / 1000), behind: ms / 1000 - ((track.lat - 50) * METERS_PER_DEGREE) / speed });
    last = track.lat;
  }
  return shown;
}
const times = (count: number, wait: number) => Array<number>(count).fill(wait);
const top = (values: number[]) => Math.max(...values);

describe('a fix every', () => {
  it.each([1, 5, 15, 30])('%i s gives a steady movement, about one fix behind', (wait) => {
    const steady = drive(times(12, wait)).filter(({ second }) => second > wait * 4);
    // At one fix a second the rounding of the positions alone changes the speed by a tenth.
    expect(Math.min(...steady.map(({ speed }) => speed))).toBeGreaterThan(6);
    expect(top(steady.map(({ speed }) => speed))).toBeLessThan(14);
    expect(top(steady.map(({ behind }) => behind))).toBeLessThan(wait * 1.2 + 0.8);
  });
  it('30 s moves a fast train too, instead of making it jump', () => {
    expect(top(drive(times(6, 30), 40).map(({ speed }) => speed))).toBeLessThan(60);
  });
});

describe('a change of pace', () => {
  it.each([
    ['30 s to 1 s', [...times(5, 30), ...times(60, 1)]],
    ['15 s to 5 s', [...times(6, 15), ...times(12, 5)]],
    ['1 s to 30 s', [...times(30, 1), ...times(5, 30)]],
    ['5 s to 15 s', [...times(10, 5), ...times(6, 15)]],
  ])('from %s never makes the vehicle jump', (_, waits) => {
    const shown = drive(waits);
    expect(top(shown.map(({ speed }) => speed))).toBeLessThan(23);
    // Then it is as close to its last fix as the new pace allows.
    expect(shown.at(-1)!.behind).toBeLessThan(waits.at(-1)! * 1.2 + 2);
  });
  it('still moves at once what could not have made the way', () => {
    const tracks = new VehicleTracks();
    for (const [index, lat] of [50, 50.02].entries()) tracks.apply({ kind: 'delta', feedTime: START, vehicles: [record({ lat, positionTime: START + index * 5 })], removed: [] }, index * 5000, true);
    expect(tracks.tracks.get(1)).toMatchObject({ lat: 50.02, moving: false });
  });
});

describe('one fix a second', () => {
  it('turns the vehicle although two fixes are too close to tell', () => {
    const tracks = new VehicleTracks();
    for (let second = 0; second < 6; second++) tracks.apply({ kind: 'delta', feedTime: START, vehicles: [fixAt(second, 6)], removed: [] }, second * 1000, true);
    expect(tracks.tracks.get(1)!.heading).toBeCloseTo(0, 0);
  });
  it('does not draw the sign again when only the position changed', () => {
    const tracks = new VehicleTracks();
    for (let second = 0; second < 4; second++) tracks.apply({ kind: 'delta', feedTime: START, vehicles: [{ ...fixAt(second, 6), bearing: 0 }], removed: [] }, second * 1000, true);
    expect(tracks.tracks.get(1)!.revision).toBe(0);
    tracks.apply({ kind: 'delta', feedTime: START, vehicles: [{ ...fixAt(5, 6), bearing: 0, delay: 200 }], removed: [] }, 5000, true);
    expect(tracks.tracks.get(1)!.revision).toBe(1);
  });
});

describe('an old position', () => {
  it('is not shown as live, even while the vehicle still slides', () => {
    const tracks = new VehicleTracks();
    const features = new VehicleFeatures();
    const context = { routeAt: () => undefined, scheme: 'light' as const, palette: palettes.light, selected: null, focusRouteId: null, lateOnly: false, onlyRoutes: null, filter: NO_FILTER };
    tracks.apply({ kind: 'snapshot', feedTime: START, vehicles: [fixAt(0, 10)], removed: [] }, 0, true);
    tracks.apply({ kind: 'delta', feedTime: START, vehicles: [fixAt(30, 10)], removed: [] }, 30_000, true);
    const opacityAt = (age: number) => features.build(tracks, { ...context, now: START + 30 + age }).features[0]?.properties?.a;
    expect([opacityAt(1), opacityAt(50), opacityAt(200), opacityAt(700)]).toEqual([1, 0.6, 0.35, undefined]);
  });
});
