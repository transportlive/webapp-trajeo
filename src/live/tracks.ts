import { buildPath, distanceMeters, pointAlongPath, projectOnPath, bearingDegrees } from '@/lib/geo';
import type { LatLon, ShapePath } from '@/lib/geo';
import type { LiveFrame, VehicleRecord } from './frame';

const MIN_SLIDE_MS = 1_000;
/** A vehicle seen every minute or less moves for this long, then waits: its next fix is anybody's guess. */
const MAX_SLIDE_MS = 35_000;
/** Beyond this the bus is moved at once: sliding would draw a false journey. */
const MAX_SLIDE_METERS = 800;
/** Unless it is a train that had the time for it. */
const MAX_METERS_PER_SECOND = 45;
const MAX_FAST_SECONDS = 45;
/** A slide lasts a little longer than the wait for the next fix, which is never on time to the second. */
const SPARE_SHARE = 0.1;
const MIN_SPARE_MS = 250;
/** A vehicle far behind its last fix, once these come faster, catches up at this many times its real pace. */
const CATCH_UP = 2;
/** Two recorded frames further apart than this hold a gap, not a movement. */
const MAX_REPLAY_GAP = 90;
const MAX_REPLAY_METERS = 1_500;
const SNAP_TO_SHAPE_METERS = 40;
const MIN_HEADING_METERS = 15;
/** A fix this much behind the last one is noise of a stopped vehicle, not a way back. */
const NOISE_METERS = 30;
const MAX_TURN_FROM_SHAPE = 60;
const MAX_SHAPES_PER_ROUTE = 40;
const MAX_ROUTES_WITH_SHAPE = 200;
/** Close enough to a way to look at no other one. */
const ON_SHAPE_METERS = 10;
/** Off every known way, on a detour for example, nobody knows the street: a longer slide would cross the houses. */
const MAX_BLIND_METERS = 100;

function samePoints(a: readonly (readonly [number, number])[], b: readonly (readonly [number, number])[]): boolean {
  return a.length === b.length && a.every(([lon, lat], i) => lon === b[i][0] && lat === b[i][1]);
}

/** Direction of travel on a shape, taken over a few metres on both sides. */
export function headingAlong(path: ShapePath, along: number): number {
  const end = path.cumulative[path.cumulative.length - 1];
  return bearingDegrees(pointAlongPath(path, Math.max(0, along - 10)), pointAlongPath(path, Math.min(end, along + 10)));
}

export interface Track {
  record: VehicleRecord;
  /** Position on screen, always between two known fixes, or beside them on the street of the route. */
  lat: number;
  lon: number;
  /** Last known heading, kept while the bus is stopped. */
  heading: number | null;
  /** Bumped when anything but the position changed. */
  revision: number;
  moving: boolean;
  fromLat: number;
  fromLon: number;
  startMs: number;
  durationMs: number;
  /** Service time of the position at the start of the slide, seconds. */
  fromTime: number;
  /** When the last fix came, and the usual wait between two of them: 0 when not known yet. */
  fixAtMs: number;
  rhythmMs: number;
  /** Where the heading was last read from two fixes. */
  headingLat: number;
  headingLon: number;
  /**
   * Distances along the route shape, when the vehicle is on a known one. Kept once the vehicle has
   * stopped, else a stopped articulated bus would straighten up in the 3D view.
   */
  along: { path: ShapePath; from: number; to: number; at: number } | null;
}

/** Longer at once, shorter by degrees: a wait that is too long shows less than one that is too short. */
function rhythmAfter(rhythmMs: number, waitMs: number): number {
  const wait = Math.min(MAX_SLIDE_MS, waitMs);
  return Math.max(wait, (rhythmMs + wait) / 2);
}

/** Time for the next slide, and no more: it is also how far the vehicle on screen is behind its last fix. */
function slideMs(rhythmMs: number, behindSeconds: number): number {
  const wait = rhythmMs + Math.max(MIN_SPARE_MS, rhythmMs * SPARE_SHARE);
  return Math.min(MAX_SLIDE_MS, Math.max(MIN_SLIDE_MS, wait, (behindSeconds * 1000) / CATCH_UP));
}

/** Service time of the position on screen. */
function shownTime(track: Track, nowMs: number): number {
  if (!track.moving) return track.record.positionTime;
  const ratio = Math.min(1, Math.max(0, (nowMs - track.startMs) / track.durationMs));
  return track.fromTime + (track.record.positionTime - track.fromTime) * ratio;
}

const looksTheSame = (a: VehicleRecord, b: VehicleRecord) =>
  a.routeIndex === b.routeIndex && a.delay === b.delay && a.stale === b.stale && a.estimated === b.estimated && a.body === b.body && a.crowding === b.crowding && a.atStop === b.atStop;

/**
 * Moves vehicles from their previous fix to the latest one. A position is
 * never extrapolated past the latest fix. Plain objects, outside React state.
 */
export class VehicleTracks {
  readonly tracks = new Map<number, Track>();
  feedTime = 0;
  private readonly shapes = new Map<number, ShapePath[]>();
  /** Routes whose every way is known. */
  private readonly complete = new Set<number>();
  private movingCount = 0;

  get animating() {
    return this.movingCount > 0;
  }

  /** The ways of a route that some screen knows: maybe not all of them. */
  addShapes(routeIndex: number, shapes: [number, number][][]) {
    const known = this.shapes.get(routeIndex) ?? [];
    for (const points of shapes) {
      if (points.length > 1 && !known.some((other) => samePoints(other.points, points))) known.push(buildPath(points));
    }
    known.length = Math.min(known.length, MAX_SHAPES_PER_ROUTE);
    this.shapes.set(routeIndex, known);
    for (const track of this.tracks.values()) {
      if (track.record.routeIndex !== routeIndex || track.along) continue;
      if (track.moving) track.along = this.alongShape(track.record, null, { lat: track.fromLat, lon: track.fromLon });
      else this.settle(track);
    }
  }

  /** Every way of a route. Those out of sight leave their place when there are too many. */
  addStreets(routeIndex: number, shapes: [number, number][][], seen: ReadonlySet<number>) {
    this.complete.add(routeIndex);
    this.addShapes(routeIndex, shapes);
    for (const index of this.shapes.keys()) {
      if (this.shapes.size <= MAX_ROUTES_WITH_SHAPE) break;
      if (seen.has(index)) continue;
      this.shapes.delete(index);
      this.complete.delete(index);
    }
  }

  /** Routes in sight whose ways are still to be asked, as long as there is room for them. */
  withoutStreet(seen: ReadonlySet<number>): number[] {
    const missing = [...seen].filter((index) => !this.complete.has(index));
    return missing.slice(0, Math.max(0, MAX_ROUTES_WITH_SHAPE - (seen.size - missing.length)));
  }

  /** The numbers of the routes have changed. */
  forgetStreets() {
    this.shapes.clear();
    this.complete.clear();
  }

  clear() {
    this.tracks.clear();
    this.movingCount = 0;
    this.feedTime = 0;
  }

  apply(frame: LiveFrame, nowMs: number, animate: boolean) {
    this.sample(nowMs);
    this.feedTime = frame.feedTime;
    if (frame.kind === 'snapshot') {
      const present = new Set(frame.vehicles.map((vehicle) => vehicle.handle));
      for (const handle of this.tracks.keys()) if (!present.has(handle)) this.tracks.delete(handle);
    }
    for (const handle of frame.removed) this.tracks.delete(handle);
    for (const record of frame.vehicles) this.upsert(record, nowMs, animate);
    this.recount();
  }

  /**
   * Shows a recording between two of its frames. Its positions are 30 s apart and rounded to about
   * 100 m: they are joined by straight lines and never laid on a street, which would look exact.
   * `speed` is the pace of the film, null when the picture stands still.
   */
  replay(from: LiveFrame, to: LiveFrame | null, at: number, nowMs: number, speed: number | null) {
    const seconds = to ? to.feedTime - from.feedTime : 0;
    const next = new Map(to && seconds > 0 && seconds <= MAX_REPLAY_GAP ? to.vehicles.map((vehicle) => [vehicle.handle, vehicle]) : []);
    const ratio = seconds > 0 ? Math.min(1, Math.max(0, (at - from.feedTime) / seconds)) : 0;
    const revisions = new Map([...this.tracks].map(([handle, { revision }]) => [handle, revision]));
    this.tracks.clear();
    this.feedTime = from.feedTime;
    for (const record of from.vehicles) {
      const target = next.get(record.handle);
      const joined = target && distanceMeters(record.lat, record.lon, target.lat, target.lon) <= MAX_REPLAY_METERS ? target : record;
      const lat = record.lat + (joined.lat - record.lat) * ratio;
      const lon = record.lon + (joined.lon - record.lon) * ratio;
      this.tracks.set(record.handle, {
        record: { ...record, lat: joined.lat, lon: joined.lon },
        lat,
        lon,
        heading: record.bearing,
        revision: (revisions.get(record.handle) ?? -1) + 1,
        moving: speed !== null && ratio < 1 && joined !== record,
        fromLat: lat,
        fromLon: lon,
        startMs: nowMs,
        durationMs: speed === null ? 0 : ((1 - ratio) * seconds * 1000) / speed,
        fromTime: at,
        fixAtMs: nowMs,
        rhythmMs: 0,
        headingLat: lat,
        headingLon: lon,
        along: null,
      });
    }
    this.recount();
  }

  private upsert(record: VehicleRecord, nowMs: number, animate: boolean) {
    const track = this.tracks.get(record.handle);
    if (!track) {
      this.tracks.set(record.handle, {
        record,
        lat: record.lat,
        lon: record.lon,
        heading: record.bearing,
        revision: 0,
        moving: false,
        fromLat: record.lat,
        fromLon: record.lon,
        startMs: nowMs,
        durationMs: 0,
        fromTime: record.positionTime,
        fixAtMs: nowMs,
        rhythmMs: 0,
        headingLat: record.lat,
        headingLon: record.lon,
        along: null,
      });
      this.settle(this.tracks.get(record.handle)!);
      return;
    }
    const previous = track.record;
    const { heading } = track;
    const shown = shownTime(track, nowMs);
    const elapsed = record.positionTime - previous.positionTime;
    if (elapsed > 0) {
      // Two fixes can come together after a cut: the time between them then says more than their arrival.
      track.rhythmMs = rhythmAfter(track.rhythmMs, Math.max(nowMs - track.fixAtMs, elapsed * 1000));
      track.fixAtMs = nowMs;
    }
    track.record = record;
    this.turn(track);
    if (track.heading !== heading || !looksTheSame(previous, record)) track.revision++;
    if (previous.lat === record.lat && previous.lon === record.lon) return;

    const gap = distanceMeters(track.lat, track.lon, record.lat, record.lon);
    const behind = Math.max(0, record.positionTime - shown);
    const along = this.alongShape(record, track.along, track);
    const isBlind = !along && this.complete.has(record.routeIndex) && this.shapes.get(record.routeIndex)!.length > 0;
    const farthest = isBlind ? MAX_BLIND_METERS : Math.max(MAX_SLIDE_METERS, Math.min(behind, MAX_FAST_SECONDS) * MAX_METERS_PER_SECOND);
    if (!animate || gap > farthest) {
      this.settle(track);
      return;
    }
    track.fromLat = track.lat;
    track.fromLon = track.lon;
    track.startMs = nowMs;
    track.fromTime = shown;
    track.durationMs = slideMs(track.rhythmMs, behind);
    track.along = along;
    track.moving = true;
  }

  /** Puts a vehicle at its last fix, on its street when it is known. */
  private settle(track: Track) {
    track.moving = false;
    track.along = this.placeOnShape(track);
    const { lat, lon } = track.along ? pointAlongPath(track.along.path, track.along.at) : track.record;
    track.lat = lat;
    track.lon = lon;
  }

  /** Without a bearing, from the way made since the last reading: at one fix a second, two of them are too close. */
  private turn(track: Track) {
    const { record } = track;
    const from = { lat: track.headingLat, lon: track.headingLon };
    if (record.bearing !== null) track.heading = record.bearing;
    else if (distanceMeters(from.lat, from.lon, record.lat, record.lon) > MIN_HEADING_METERS) track.heading = bearingDegrees(from, record);
    else return;
    track.headingLat = record.lat;
    track.headingLon = record.lon;
  }

  /** Where a vehicle that does not slide stands on its route. Its heading tells which way. */
  private placeOnShape({ record, heading }: Track): Track['along'] {
    if (heading === null) return null;
    let best: Track['along'] = null;
    let bestOffset = SNAP_TO_SHAPE_METERS;
    for (const path of this.shapes.get(record.routeIndex) ?? []) {
      const { along, offset } = projectOnPath(path, record.lat, record.lon);
      if (offset >= bestOffset) continue;
      const turn = Math.abs(((headingAlong(path, along) - heading + 540) % 360) - 180);
      if (turn >= MAX_TURN_FROM_SHAPE) continue;
      best = { path, from: along, to: along, at: along };
      bestOffset = offset;
      if (offset < ON_SHAPE_METERS) break;
    }
    return best;
  }

  /** The way from a place on screen to a fix, by the nearest shape that leads there. */
  private alongShape(to: VehicleRecord, last: Track['along'], from: LatLon): Track['along'] {
    if (last) {
      // Stands still on the same street: hold it there rather than turn it around.
      const { path, at } = last;
      const { along, offset } = projectOnPath(path, to.lat, to.lon);
      if (offset < SNAP_TO_SHAPE_METERS && along <= at && along > at - NOISE_METERS) return { path, from: at, to: at, at };
    }
    const known = this.shapes.get(to.routeIndex) ?? [];
    const paths = last && known.includes(last.path) ? [last.path, ...known.filter((path) => path !== last.path)] : known;
    const gap = distanceMeters(from.lat, from.lon, to.lat, to.lon);
    let best: Track['along'] = null;
    let bestOffset = Infinity;
    for (const path of paths) {
      const b = projectOnPath(path, to.lat, to.lon);
      if (b.offset >= SNAP_TO_SHAPE_METERS) continue;
      const a = projectOnPath(path, from.lat, from.lon);
      const travelled = b.along - a.along;
      // A much longer way round means the wrong direction or a loop: go straight.
      if (a.offset >= SNAP_TO_SHAPE_METERS || travelled <= 0 || travelled >= gap * 3 + 50 || a.offset + b.offset >= bestOffset) continue;
      best = { path, from: a.along, to: b.along, at: a.along };
      bestOffset = a.offset + b.offset;
      if (bestOffset < ON_SHAPE_METERS) break;
    }
    return best;
  }

  /** Updates displayed positions. Returns true when at least one changed. */
  sample(nowMs: number): boolean {
    if (this.movingCount === 0) return false;
    let moving = 0;
    for (const track of this.tracks.values()) {
      if (!track.moving) continue;
      const progress = track.durationMs === 0 ? 1 : (nowMs - track.startMs) / track.durationMs;
      if (progress >= 1) {
        const { along } = track;
        if (along) along.at = along.to;
        // The raw fix is often on the pavement, or in the house next to it.
        const { lat, lon } = along ? pointAlongPath(along.path, along.to) : track.record;
        track.lat = lat;
        track.lon = lon;
        track.moving = false;
        continue;
      }
      const ratio = Math.max(0, progress);
      if (track.along) {
        track.along.at = track.along.from + (track.along.to - track.along.from) * ratio;
        const point = pointAlongPath(track.along.path, track.along.at);
        track.lat = point.lat;
        track.lon = point.lon;
      } else {
        track.lat = track.fromLat + (track.record.lat - track.fromLat) * ratio;
        track.lon = track.fromLon + (track.record.lon - track.fromLon) * ratio;
      }
      moving++;
    }
    this.movingCount = moving;
    return true;
  }

  private recount() {
    let moving = 0;
    for (const track of this.tracks.values()) if (track.moving) moving++;
    this.movingCount = moving;
  }
}

/** Displayed position, latest fix, and the time left to reach it. */
export function slideOf(track: Track, nowMs: number) {
  const remainingMs = track.moving ? Math.max(0, track.startMs + track.durationMs - nowMs) : 0;
  return { lat: track.lat, lon: track.lon, target: { lat: track.record.lat, lon: track.record.lon }, remainingMs };
}

/**
 * Time between two map updates. A bus at 50 km/h crosses 0.6 px/s at zoom 11
 * and 36 px/s at zoom 17: more updates would not be visible.
 */
export function frameIntervalMs(zoom: number): number {
  // Seen from this far, a vehicle needs several seconds to cross one pixel, and there are thousands.
  if (zoom < 9) return 4000;
  if (zoom < 12) return 1000;
  if (zoom < 14) return 250;
  return zoom < 16 ? 100 : 50;
}
