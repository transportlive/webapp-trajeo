import { encodeFrame, encodeHistory } from '../tools/mock/frames';
import type { LiveFrame, VehicleRecord } from '@/live/frame';
import { FrameError, decodeFrame, decodeHistory } from '@/live/frame';

const vehicle: VehicleRecord = {
  handle: 4_294_967_290,
  lat: 50.46123,
  lon: 4.86987,
  routeIndex: 512,
  delay: -75,
  positionTime: 1_798_054_610,
  bearing: 358,
  speedKmh: 47,
  crowding: 3,
  atStop: true,
  stale: false,
  estimated: false,
  body: 'articulated',
};
const frame: LiveFrame = { kind: 'delta', feedTime: 1_798_054_620, vehicles: [vehicle], removed: [7, 4_000_000_000] };

describe('decodeFrame', () => {
  it('reads every field, removed handles included', () => {
    expect(decodeFrame(encodeFrame(frame))).toEqual(frame);
  });

  it('follows the byte layout of the contract', () => {
    // Written by hand, so that a mistake shared by encoder and decoder is caught.
    const bytes = new Uint8Array(12 + 24);
    const view = new DataView(bytes.buffer);
    bytes[0] = 1;
    view.setUint16(2, 1, true);
    view.setUint32(8, 1000, true);
    view.setUint32(12, 42, true);
    view.setInt32(16, 5_046_000, true);
    view.setInt32(20, -486_000, true);
    view.setUint16(24, 65_535, true);
    view.setInt16(26, -32_768, true);
    view.setUint32(28, 990, true);
    // Flags: stale (bit 1) and an articulated body (2 in bits 2-3).
    bytes.set([255, 255, 9, 2 | (2 << 2)], 32);
    expect(decodeFrame(bytes.buffer)).toEqual({
      kind: 'snapshot',
      feedTime: 1000,
      removed: [],
      vehicles: [
        { handle: 42, lat: 50.46, lon: -4.86, routeIndex: 65_535, delay: null, positionTime: 990, bearing: null, speedKmh: null, body: 'articulated',
          crowding: 0, atStop: false, stale: true, estimated: false },
      ],
    });
  });

  it('reads bit 4 as an estimated position, apart from the body', () => {
    const [read] = decodeFrame(encodeFrame({ ...frame, vehicles: [{ ...vehicle, estimated: true, atStop: false, speedKmh: null }] })).vehicles;
    expect(read).toMatchObject({ estimated: true, stale: false, body: 'articulated', speedKmh: null });
    const bytes = new Uint8Array(encodeFrame({ ...frame, vehicles: [{ ...vehicle, estimated: true, atStop: false, body: 'unknown' }] }));
    expect(bytes[12 + 23]).toBe(16);
  });

  it('refuses unknown versions and wrong lengths', () => {
    const wrongVersion = encodeFrame(frame);
    new DataView(wrongVersion).setUint8(0, 2);
    expect(() => decodeFrame(wrongVersion)).toThrow(FrameError);
    expect(() => decodeFrame(encodeFrame(frame).slice(0, -1))).toThrow(FrameError);
    expect(() => decodeFrame(new ArrayBuffer(3))).toThrow(FrameError);
  });
});

describe('decodeHistory', () => {
  it('reads a sequence of frames', () => {
    const frames = [0, 30].map((offset): LiveFrame => ({ kind: 'snapshot', feedTime: 1000 + offset, vehicles: [vehicle], removed: [] }));
    expect(decodeHistory(encodeHistory(frames))).toEqual(frames);
    expect(decodeHistory(new ArrayBuffer(0))).toEqual([]);
  });

  it('refuses a truncated answer', () => {
    expect(() => decodeHistory(encodeHistory([frame]).slice(0, -5))).toThrow(FrameError);
  });
});
