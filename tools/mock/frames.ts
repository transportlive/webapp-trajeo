/** Encoder of the binary live frame, for the mock server and the tests. */
import type { LiveFrame } from '../../src/live/frame.ts';
import { FRAME_BODIES } from '../../src/live/frame.ts';

export function encodeFrame({ kind, feedTime, vehicles, removed }: LiveFrame): ArrayBuffer {
  const buffer = new ArrayBuffer(12 + vehicles.length * 24 + removed.length * 4);
  const view = new DataView(buffer);
  view.setUint8(0, 1);
  view.setUint8(1, kind === 'snapshot' ? 0 : 1);
  view.setUint16(2, vehicles.length, true);
  view.setUint16(4, removed.length, true);
  view.setUint32(8, feedTime, true);
  let at = 12;
  for (const vehicle of vehicles) {
    view.setUint32(at, vehicle.handle, true);
    view.setInt32(at + 4, Math.round(vehicle.lat * 1e5), true);
    view.setInt32(at + 8, Math.round(vehicle.lon * 1e5), true);
    view.setUint16(at + 12, vehicle.routeIndex, true);
    view.setInt16(at + 14, vehicle.delay ?? -32768, true);
    view.setUint32(at + 16, vehicle.positionTime, true);
    view.setUint8(at + 20, vehicle.bearing === null ? 255 : Math.floor(vehicle.bearing / 2) % 180);
    view.setUint8(at + 21, vehicle.speedKmh ?? 255);
    view.setUint8(at + 22, vehicle.crowding);
    view.setUint8(at + 23, (vehicle.atStop ? 1 : 0) | (vehicle.stale ? 2 : 0) | (FRAME_BODIES.indexOf(vehicle.body) << 2) | (vehicle.estimated ? 16 : 0));
    at += 24;
  }
  for (const handle of removed) {
    view.setUint32(at, handle, true);
    at += 4;
  }
  return buffer;
}

export function encodeHistory(frames: LiveFrame[]): ArrayBuffer {
  const parts = frames.map(encodeFrame);
  const out = new Uint8Array(parts.reduce((total, part) => total + 4 + part.byteLength, 0));
  let at = 0;
  for (const part of parts) {
    new DataView(out.buffer).setUint32(at, part.byteLength, true);
    out.set(new Uint8Array(part), at + 4);
    at += 4 + part.byteLength;
  }
  return out.buffer;
}
