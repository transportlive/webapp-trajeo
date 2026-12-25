import type { LiveFrame, VehicleRecord } from '@/live/frame';
import { VehicleTracks, frameIntervalMs, headingAlong } from '@/live/tracks';

const record = (patch: Partial<VehicleRecord>): VehicleRecord => ({
  handle: 1, lat: 50, lon: 5, routeIndex: 0, delay: 0, positionTime: 1000, bearing: null, speedKmh: null, crowding: 0, atStop: false, stale: false, estimated: false, body: 'unknown', ...patch,
});
const frame = (vehicles: VehicleRecord[], kind: LiveFrame['kind'] = 'delta', removed: number[] = []): LiveFrame => ({ kind, feedTime: 1000, vehicles, removed });

function moving(animate = true, lat = 50.002) {
  const tracks = new VehicleTracks();
  tracks.apply(frame([record({})], 'snapshot'), 0, animate);
  tracks.apply(frame([record({ lat, positionTime: 1010 })]), 1000, animate);
  return { tracks, track: tracks.tracks.get(1)! };
}

describe('VehicleTracks', () => {
  it('slides between two fixes and never goes past the last one', () => {
    const { tracks, track } = moving();
    expect(track.lat).toBe(50);
    // Ten seconds between the fixes, and one to spare.
    tracks.sample(6500);
    expect(track.lat).toBeCloseTo(50.001, 6);
    tracks.sample(60_000);
    expect(track.lat).toBe(50.002);
    expect(tracks.animating).toBe(false);
  });

  it('jumps when motion is reduced or the gap is too large', () => {
    expect(moving(false).track.lat).toBe(50.002);
    expect(moving(true, 50.02).track.lat).toBe(50.02);
  });

  it('starts the next slide from the position on screen', () => {
    const { tracks, track } = moving();
    tracks.apply(frame([record({ lat: 50.003, positionTime: 1020 })]), 6500, true);
    expect(track.fromLat).toBeCloseTo(50.001, 6);
  });

  it('follows the shape of the route', () => {
    const { tracks } = moving();
    tracks.clear();
    // A right angle: east, then north.
    tracks.addShapes(0, [[[5, 50], [5.003, 50], [5.003, 50.002]]]);
    tracks.apply(frame([record({})], 'snapshot'), 0, true);
    tracks.apply(frame([record({ lat: 50.002, lon: 5.003, positionTime: 1010 })]), 0, true);
    tracks.sample(3000);
    const track = tracks.tracks.get(1)!;
    expect(track.lat).toBeCloseTo(50, 6);
    expect(track.lon).toBeGreaterThan(5.001);
  });

  it('keeps the shape once the slide has ended, and on a jump', () => {
    const tracks = new VehicleTracks();
    const corner: [number, number][] = [[5, 50], [5.003, 50], [5.003, 50.02]];
    tracks.addShapes(0, [corner, [...corner].reverse()]);
    tracks.apply(frame([record({ bearing: 90 })], 'snapshot'), 0, true);
    const track = tracks.tracks.get(1)!;
    expect(track.along?.at).toBeCloseTo(0, 1);
    tracks.apply(frame([record({ lat: 50.001, lon: 5.003, positionTime: 1010 })]), 0, true);
    tracks.sample(60_000);
    expect(track.moving).toBe(false);
    const stopped = track.along!.at;
    expect(stopped).toBeGreaterThan(300);
    // The noise of a parked vehicle does not turn it around.
    tracks.apply(frame([record({ lat: 50.0009, lon: 5.003, positionTime: 1020 })]), 60_000, true);
    tracks.sample(120_000);
    expect(track.along!.at).toBeCloseTo(stopped, 3);
    tracks.apply(frame([record({ lat: 50.018, lon: 5.003, bearing: 0, positionTime: 1030 })]), 120_000, true);
    expect(track.moving).toBe(false);
    expect(track.along!.at).toBeGreaterThan(2000);
    tracks.apply(frame([record({ lat: 50.018, lon: 5.003, bearing: 180, positionTime: 1040 })]), 120_000, true);
    expect(headingAlong(track.along!.path, track.along!.at)).toBeCloseTo(0, 0);
  });

  it('stays on the street at the end of a slide, and not on the raw fix beside it', () => {
    const tracks = new VehicleTracks();
    tracks.addStreets(0, [[[5, 50], [5.01, 50]]], new Set([0]));
    tracks.apply(frame([record({ bearing: 90, lat: 50.0002 })], 'snapshot'), 0, true);
    const track = tracks.tracks.get(1)!;
    expect(track.lat).toBeCloseTo(50, 6);
    tracks.apply(frame([record({ bearing: 90, lat: 50.0002, lon: 5.003, positionTime: 1010 })]), 1000, true);
    tracks.sample(60_000);
    expect([track.moving, track.lat, track.lon]).toEqual([false, expect.closeTo(50, 6), expect.closeTo(5.003, 5)]);
  });

  it('goes back to the street when its way comes during a slide', () => {
    const { tracks } = moving();
    tracks.addStreets(0, [[[5, 50], [5.001, 50.001], [5, 50.002]]], new Set([0]));
    tracks.sample(6500);
    expect(tracks.tracks.get(1)!.lon).toBeCloseTo(5.001, 4);
  });

  it('takes the variant that is the nearest, not the first one', () => {
    const tracks = new VehicleTracks();
    tracks.addStreets(0, [[[5, 50.0003], [5.01, 50.0003]], [[5, 50], [5.01, 50]]], new Set([0]));
    tracks.apply(frame([record({ bearing: 90 })], 'snapshot'), 0, true);
    expect(tracks.tracks.get(1)!.lat).toBeCloseTo(50, 6);
  });

  it('jumps rather than cross the houses when it leaves every known way', () => {
    const tracks = new VehicleTracks();
    tracks.addStreets(0, [[[5, 50], [5.01, 50]]], new Set([0]));
    tracks.apply(frame([record({ bearing: 90 })], 'snapshot'), 0, true);
    tracks.apply(frame([record({ lat: 50.003, positionTime: 1010 })]), 1000, true);
    expect([tracks.tracks.get(1)!.moving, tracks.tracks.get(1)!.lat]).toEqual([false, 50.003]);
  });

  it('places a vehicle that already stands on a shape learnt later', () => {
    const tracks = new VehicleTracks();
    tracks.apply(frame([record({ bearing: 270 })], 'snapshot'), 0, true);
    tracks.addShapes(0, [[[4.99, 50], [5.01, 50]], [[5.01, 50], [4.99, 50]]]);
    const { along } = tracks.tracks.get(1)!;
    expect(headingAlong(along!.path, along!.at)).toBeCloseTo(270, 0);
  });

  it('drops removed vehicles, and those missing from a snapshot', () => {
    const tracks = new VehicleTracks();
    tracks.apply(frame([record({}), record({ handle: 2 }), record({ handle: 3 })], 'snapshot'), 0, true);
    tracks.apply(frame([], 'delta', [2]), 0, true);
    expect([...tracks.tracks.keys()]).toEqual([1, 3]);
    tracks.apply(frame([record({ handle: 3 })], 'snapshot'), 0, true);
    expect([...tracks.tracks.keys()]).toEqual([3]);
  });

  it('keeps the heading of a stopped bus', () => {
    const { tracks, track } = moving();
    expect(track.heading).toBeCloseTo(0);
    tracks.apply(frame([record({ lat: 50.002, positionTime: 1020 })]), 60_000, true);
    expect(track.heading).toBeCloseTo(0);
  });

  it('updates more often when zoomed in', () => {
    const intervals = [8, 13, 15, 17].map(frameIntervalMs);
    expect(intervals).toEqual([...intervals].sort((a, b) => b - a));
  });
});
