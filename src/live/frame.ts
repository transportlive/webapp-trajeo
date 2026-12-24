/** Decoder of the binary live frame, version 1. See docs/api-contract.md. */
import type { BusBody } from '@/models/vehicle';

export const FRAME_VERSION = 1;
const HEADER_BYTES = 12;
const RECORD_BYTES = 24;
export const UNKNOWN_ROUTE_INDEX = 0xffff;

/** By value of bits 2-3 of the flags. An older server leaves them at zero. */
export const FRAME_BODIES = ['unknown', 'standard', 'articulated', 'midi'] as const satisfies readonly BusBody[];

export interface VehicleRecord {
  handle: number;
  lat: number;
  lon: number;
  routeIndex: number;
  delay: number | null;
  positionTime: number;
  bearing: number | null;
  speedKmh: number | null;
  crowding: 0 | 1 | 2 | 3;
  atStop: boolean;
  stale: boolean;
  /** Computed from the timetable, not measured. */
  estimated: boolean;
  /** Only meaningful for a bus: the kind comes from the route. */
  body: BusBody;
}

export interface LiveFrame {
  kind: 'snapshot' | 'delta';
  feedTime: number;
  vehicles: VehicleRecord[];
  removed: number[];
}

export class FrameError extends Error {}

export function decodeFrame(buffer: ArrayBuffer, offset = 0, length = buffer.byteLength - offset): LiveFrame {
  if (length < HEADER_BYTES) throw new FrameError('frame shorter than its header');
  const view = new DataView(buffer, offset, length);
  const version = view.getUint8(0);
  if (version !== FRAME_VERSION) throw new FrameError(`unsupported frame version ${version}`);
  const kind = view.getUint8(1);
  if (kind > 1) throw new FrameError(`unknown frame kind ${kind}`);
  const vehicleCount = view.getUint16(2, true);
  const removedCount = view.getUint16(4, true);
  const expected = HEADER_BYTES + vehicleCount * RECORD_BYTES + removedCount * 4;
  if (length !== expected) throw new FrameError(`frame is ${length} bytes, expected ${expected}`);

  const vehicles: VehicleRecord[] = new Array(vehicleCount);
  let at = HEADER_BYTES;
  for (let i = 0; i < vehicleCount; i++, at += RECORD_BYTES) {
    const delay = view.getInt16(at + 14, true);
    const bearing = view.getUint8(at + 20);
    const speed = view.getUint8(at + 21);
    const crowding = view.getUint8(at + 22);
    const flags = view.getUint8(at + 23);
    vehicles[i] = {
      handle: view.getUint32(at, true),
      lat: view.getInt32(at + 4, true) / 1e5,
      lon: view.getInt32(at + 8, true) / 1e5,
      routeIndex: view.getUint16(at + 12, true),
      delay: delay === -32768 ? null : delay,
      positionTime: view.getUint32(at + 16, true),
      bearing: bearing === 255 ? null : bearing * 2,
      speedKmh: speed === 255 ? null : speed,
      crowding: (crowding <= 3 ? crowding : 0) as VehicleRecord['crowding'],
      atStop: (flags & 1) !== 0,
      stale: (flags & 2) !== 0,
      estimated: (flags & 16) !== 0,
      body: FRAME_BODIES[(flags >> 2) & 3],
    };
  }
  const removed: number[] = new Array(removedCount);
  for (let i = 0; i < removedCount; i++, at += 4) removed[i] = view.getUint32(at, true);

  return { kind: kind === 0 ? 'snapshot' : 'delta', feedTime: view.getUint32(8, true), vehicles, removed };
}

/** History response: a sequence of `u32 byteLength` + snapshot frame. */
export function decodeHistory(buffer: ArrayBuffer): LiveFrame[] {
  const view = new DataView(buffer);
  const frames: LiveFrame[] = [];
  let at = 0;
  while (at < buffer.byteLength) {
    if (at + 4 > buffer.byteLength) throw new FrameError('truncated history length');
    const length = view.getUint32(at, true);
    at += 4;
    if (at + length > buffer.byteLength) throw new FrameError('truncated history frame');
    frames.push(decodeFrame(buffer, at, length));
    at += length;
  }
  return frames;
}
