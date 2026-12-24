import type { FeatureCollection } from 'geojson';
import type { Route } from '@/models/route';
import { kindOfRoute } from '@/lib/network';
import type { Track } from '@/live/tracks';
import type { VehicleProperties } from '@/map/layers';
import { signSpriteName } from '@/map/sprites';
import type { Vehicle3D, VehiclePose } from './scene';
import { VehicleScene } from './scene';
import type { View3D } from './view';

type Entry = Vehicle3D & { source: VehicleProperties };

/** Feeds the 3D scene with the vehicles that the 2D view would draw: same filters, same labels. */
export class LiveScene {
  private readonly scene = new VehicleScene();
  private readonly entries = new Map<number, Entry>();
  private readonly list: Vehicle3D[] = [];

  build(
    flat: FeatureCollection,
    tracks: ReadonlyMap<number, Track>,
    routeAt: (index: number) => Route | undefined,
    view: View3D,
    nowMs: number,
  ): FeatureCollection {
    this.list.length = 0;
    for (const { properties } of flat.features) {
      const source = properties as VehicleProperties;
      const track = tracks.get(source.h);
      if (!track) continue;
      let entry = this.entries.get(source.h);
      if (!entry || entry.source !== source) {
        const { record } = track;
        entry = {
          source,
          handle: source.h,
          lat: 0,
          lon: 0,
          heading: null,
          kind: kindOfRoute(routeAt(record.routeIndex)),
          body: record.body,
          path: null,
          along: 0,
          late: source.l === 1,
          opacity: source.a,
          selected: source.x === 1,
          // The arrow of the 2D sign assumes that north is up.
          label: { ...source, s: signSpriteName(source.n.length + source.d.length, null) },
        };
        this.entries.set(source.h, entry);
      }
      entry.lat = track.lat;
      entry.lon = track.lon;
      // A position too old to know the direction is drawn as a round marker.
      const oriented = !source.w.startsWith('dot');
      entry.heading = oriented ? track.heading : null;
      entry.path = oriented && track.along ? track.along.path : null;
      entry.along = track.along?.at ?? 0;
      this.list.push(entry);
    }
    if (this.entries.size > tracks.size + 100) {
      for (const handle of this.entries.keys()) if (!tracks.has(handle)) this.entries.delete(handle);
    }
    return this.scene.build(this.list, view, nowMs);
  }

  poseOf(handle: number, out: VehiclePose) {
    return this.scene.poseOf(handle, out);
  }

  /** Vehicles drawn at the last step. */
  get size() {
    return this.scene.size;
  }

  clear() {
    this.scene.clear();
    this.entries.clear();
  }
}
