import type { LiveFrame, VehicleRecord } from './frame';

/** The pieces of one answer follow each other at once: this long without another one ends the burst. */
const QUIET_MS = 100;
/** On a very slow network the picture is shown before it is complete. */
const MAX_WAIT_MS = 1_500;

/** One frame that leaves the same picture as `pieces` applied one after the other. */
export function mergeFrames(pieces: LiveFrame[]): LiveFrame {
  let kind: LiveFrame['kind'] = 'delta';
  const vehicles = new Map<number, VehicleRecord>();
  const removed = new Set<number>();
  for (const piece of pieces) {
    if (piece.kind === 'snapshot') {
      kind = 'snapshot';
      vehicles.clear();
      removed.clear();
    }
    for (const handle of piece.removed) {
      vehicles.delete(handle);
      removed.add(handle);
    }
    for (const vehicle of piece.vehicles) {
      vehicles.set(vehicle.handle, vehicle);
      removed.delete(vehicle.handle);
    }
  }
  return { kind, feedTime: pieces[pieces.length - 1].feedTime, vehicles: [...vehicles.values()], removed: [...removed] };
}

/**
 * The server cuts a large answer into a snapshot and the deltas that complete it. Shown one by one,
 * the vehicles of the map would vanish and come back, and their count with them.
 */
export class FrameBatch {
  private pieces: LiveFrame[] = [];
  private startedAt = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly publish: (frame: LiveFrame) => void) {}

  add(piece: LiveFrame) {
    const now = Date.now();
    if (this.pieces.length === 0) this.startedAt = now;
    this.pieces.push(piece);
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), Math.max(0, Math.min(QUIET_MS, this.startedAt + MAX_WAIT_MS - now)));
  }

  /** The connection ended before the last piece: the next one starts with a new snapshot. */
  drop() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.pieces = [];
  }

  private flush() {
    const { pieces } = this;
    this.drop();
    this.publish(mergeFrames(pieces));
  }
}
