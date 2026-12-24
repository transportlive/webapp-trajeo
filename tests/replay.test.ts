import type { LiveFrame, VehicleRecord } from '@/live/frame';
import { VehicleTracks } from '@/live/tracks';

const vehicle = (handle: number, lat: number, lon = 5): VehicleRecord => ({
  handle, lat, lon, routeIndex: 0, delay: 0, positionTime: 1000, bearing: 90, speedKmh: null, crowding: 0, atStop: false, stale: false, estimated: false, body: 'unknown',
});
const frame = (feedTime: number, vehicles: VehicleRecord[]): LiveFrame => ({ kind: 'snapshot', feedTime, vehicles, removed: [] });

describe('recorded positions', () => {
  const from = frame(1000, [vehicle(1, 50), vehicle(2, 50.1), vehicle(3, 50.2)]);
  const to = frame(1030, [vehicle(1, 50.003), vehicle(2, 50.5)]);
  it('are joined at the pace of the film, on a straight line', () => {
    const tracks = new VehicleTracks();
    tracks.addShapes(0, [[[5, 50], [5.001, 50.0015], [5, 50.003]]]);
    tracks.replay(from, to, 1010, 0, 10);
    const track = tracks.tracks.get(1)!;
    expect(track.lat).toBeCloseTo(50.001, 6);
    // 20 s are left, played ten times faster.
    tracks.sample(1000);
    expect(track.lat).toBeCloseTo(50.002, 6);
    expect([track.lon, track.along]).toEqual([5, null]);
    tracks.sample(2001);
    expect(tracks.animating).toBe(false);
  });
  it('stand still when paused, and never cross a gap or an impossible distance', () => {
    const tracks = new VehicleTracks();
    tracks.replay(from, to, 1015, 0, null);
    expect(tracks.animating).toBe(false);
    expect(tracks.tracks.get(1)!.lat).toBeCloseTo(50.0015, 6);
    expect([tracks.tracks.get(2)!.lat, tracks.tracks.get(3)!.lat]).toEqual([50.1, 50.2]);
    tracks.replay(from, { ...to, feedTime: 1600 }, 1300, 0, 1);
    expect(tracks.tracks.get(1)!.lat).toBe(50);
  });
  it('change their sign between two frames', () => {
    const tracks = new VehicleTracks();
    tracks.replay(from, to, 1000, 0, null);
    const before = tracks.tracks.get(1)!.revision;
    tracks.replay(to, null, 1030, 0, null);
    expect(tracks.tracks.get(1)!.revision).toBeGreaterThan(before);
  });
});
