import { FrameBatch, mergeFrames } from '@/live/batch';
import type { LiveFrame, VehicleRecord } from '@/live/frame';
import { VehicleTracks } from '@/live/tracks';

const vehicle = (handle: number, lat = 50): VehicleRecord => ({
  handle, lat, lon: 4, routeIndex: 0, delay: 0, positionTime: 1000, bearing: 0, speedKmh: null, crowding: 0, atStop: false, stale: false, estimated: false, body: 'unknown',
});
const frame = (kind: LiveFrame['kind'], vehicles: VehicleRecord[], removed: number[] = [], feedTime = 1000): LiveFrame => ({ kind, feedTime, vehicles, removed });
const handles = ({ vehicles }: LiveFrame) => vehicles.map(({ handle }) => handle);

describe('an answer cut into pieces', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('is published once, complete, after the last piece', () => {
    const publish = jest.fn();
    const batch = new FrameBatch(publish);
    batch.add(frame('snapshot', [vehicle(1), vehicle(2)]));
    jest.advanceTimersByTime(60);
    batch.add(frame('delta', [vehicle(3)]));
    jest.advanceTimersByTime(60);
    expect(publish).not.toHaveBeenCalled();
    jest.advanceTimersByTime(60);
    expect(publish).toHaveBeenCalledTimes(1);
    expect(publish.mock.lastCall[0].kind).toBe('snapshot');
    expect(handles(publish.mock.lastCall[0])).toEqual([1, 2, 3]);
  });

  it('never leaves out a vehicle that was already on the map', () => {
    const tracks = new VehicleTracks();
    tracks.apply(frame('snapshot', [vehicle(1), vehicle(2), vehicle(3)]), 0, true);
    const before = tracks.tracks.get(3);
    const sizes: number[] = [];
    const batch = new FrameBatch((whole) => {
      tracks.apply(whole, 100, true);
      sizes.push(tracks.tracks.size);
    });
    [frame('snapshot', [vehicle(1)]), frame('delta', [vehicle(2)]), frame('delta', [vehicle(3)])].forEach((piece) => batch.add(piece));
    jest.runAllTimers();
    expect(sizes).toEqual([3]);
    expect(tracks.tracks.get(3)).toBe(before);
  });

  it('does not wait for ever on a slow network', () => {
    const publish = jest.fn();
    const batch = new FrameBatch(publish);
    for (let i = 0; i < 40; i++) {
      batch.add(frame('delta', [vehicle(i)]));
      jest.advanceTimersByTime(80);
    }
    expect(publish).toHaveBeenCalledTimes(2);
  });

  it('is forgotten when the connection ends in the middle', () => {
    const publish = jest.fn();
    const batch = new FrameBatch(publish);
    batch.add(frame('snapshot', [vehicle(1)]));
    batch.drop();
    jest.runAllTimers();
    expect(publish).not.toHaveBeenCalled();
  });
});

describe('merged frames', () => {
  it('keep the last word on each vehicle', () => {
    const merged = mergeFrames([frame('delta', [vehicle(1), vehicle(2)], [3]), frame('delta', [vehicle(1, 51), vehicle(3)], [2], 1020)]);
    expect(merged).toMatchObject({ kind: 'delta', feedTime: 1020, removed: [2] });
    expect(merged.vehicles.map(({ handle, lat }) => [handle, lat])).toEqual([[1, 51], [3, 50]]);
  });
  it('start again at a new snapshot', () => {
    const merged = mergeFrames([frame('delta', [vehicle(1)], [9]), frame('snapshot', [vehicle(2)]), frame('delta', [vehicle(4)])]);
    expect(merged).toMatchObject({ kind: 'snapshot', removed: [] });
    expect(handles(merged)).toEqual([2, 4]);
  });
});
