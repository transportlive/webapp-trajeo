import type { Bbox } from '@/lib/geo';
import { decodePolyline } from '@/lib/geo';
import type { Route, RouteShapes } from '@/models/route';
import type { VehicleTracks } from './tracks';

/** Seen from further away, the corner that a vehicle cuts is a few pixels wide. */
const MIN_ZOOM = 12.5;
/** Lines asked in one request, the most that the server accepts. */
const LINES_AT_ONCE = 20;
/** After a failure the vehicles go without their street for a while. */
const RETRY_MS = 30_000;

type Ask = (routeIds: string[]) => Promise<{ items: RouteShapes[] }>;

/** Asks for the ways of the lines in sight, so that their vehicles follow the street or the rails. */
export class Streets {
  private busy = false;
  private pausedUntil = 0;

  constructor(private readonly ask: Ask) {}

  /** True when a way came: the vehicles have to be drawn again. */
  async load(tracks: VehicleTracks, view: { bbox: Bbox; zoom: number }, routeAt: (index: number) => Route | undefined, nowMs: number): Promise<boolean> {
    if (this.busy || view.zoom < MIN_ZOOM || nowMs < this.pausedUntil) return false;
    const [west, south, east, north] = view.bbox;
    const seen = new Set<number>();
    for (const { record, lat, lon } of tracks.tracks.values()) {
      if (lon >= west && lon <= east && lat >= south && lat <= north) seen.add(record.routeIndex);
    }
    const missing = new Map<string, number>();
    for (const index of tracks.withoutStreet(seen)) {
      const id = routeAt(index)?.id;
      if (id) missing.set(id, index);
      if (missing.size === LINES_AT_ONCE) break;
    }
    if (!missing.size) return false;
    this.busy = true;
    try {
      const { items } = await this.ask([...missing.keys()]);
      const found = new Map(items.map(({ routeId, shapes }) => [routeId, shapes]));
      // A line that the server left out has no way: it is not asked again.
      for (const [id, index] of missing) if (routeAt(index)?.id === id) tracks.addStreets(index, (found.get(id) ?? []).map(decodePolyline), seen);
      return true;
    } catch {
      this.pausedUntil = nowMs + RETRY_MS;
      return false;
    } finally {
      this.busy = false;
    }
  }
}
