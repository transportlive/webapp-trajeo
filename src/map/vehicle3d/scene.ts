import type { Feature, FeatureCollection, MultiPolygon, Point } from 'geojson';
import type { BodyModel, BodyType, BusBody, Detail, Part, PartName, VehicleKind } from './body';
import { bodyModel, bodyTypeOf, lateBar } from './body';
import type { RoutePath } from './pose';
import { allocatePart, createPose, poseHeading, poseOnPath, poseStraight, writePart } from './pose';
import type { View3D } from './view';
import { detailFor, groundUnder, sizeFactor } from './view';

export interface Vehicle3D {
  handle: number;
  lat: number;
  lon: number;
  /** Degrees clockwise from north, null when not known. */
  heading: number | null;
  kind: VehicleKind;
  body: BusBody;
  /** Route shape and distance along it, when the vehicle is on a known one. */
  path: RoutePath | null;
  along: number;
  late: boolean;
  /** Below 1 for old positions and lines out of focus. */
  opacity: number;
  selected: boolean;
  /** Properties of the label. A new object when something in it changes. */
  label: object;
}

/** Short names: they are serialised at every step on native. */
interface PartProperties {
  /** Handle. */
  h: number;
  /** Part. */
  k: PartName;
  /** Base and top, metres. */
  b: number;
  t: number;
  /** 1 when faded. */
  f: 0 | 1;
  /** 1 when selected. */
  x: 0 | 1;
}

interface Rig {
  type: BodyType;
  detail: Detail;
  late: boolean;
  model: BodyModel;
  parts: Part[];
  features: Feature<MultiPolygon, PartProperties>[];
  label: Feature<Point>;
  heading: number;
  /** Values the features were last written for. */
  lat: number;
  lon: number;
  drawnHeading: number;
  along: number;
  path: RoutePath | null;
  scale: number;
  seen: number;
}

export interface VehiclePose {
  lat: number;
  lon: number;
  heading: number;
}

/** Turning speed of a vehicle whose route is not known, degrees per second. */
const TURN_RATE = 120;
/** Ground kept around the view: the longest vehicle at its largest size. */
const MARGIN_METERS = 160;
const LABEL_GAP = 1.5;

const pose = createPose();

/**
 * Turns the vehicles in view into the single GeoJSON source of the 3D view.
 * Features are kept from one step to the next and written in place.
 */
export class VehicleScene {
  private readonly rigs = new Map<number, Rig>();
  private readonly features: Feature[] = [];
  private readonly collection: FeatureCollection = { type: 'FeatureCollection', features: this.features };
  private step = 0;
  private lastMs = 0;
  private visible: Vehicle3D[] = [];

  /** The returned object is reused by the next call. */
  build(vehicles: Iterable<Vehicle3D>, view: View3D, nowMs: number): FeatureCollection {
    const [west, south, east, north] = view.bbox;
    const marginLat = MARGIN_METERS / 111_195;
    const marginLon = marginLat / Math.cos(view.center.lat * (Math.PI / 180));
    const visible = this.visible;
    visible.length = 0;
    for (const vehicle of vehicles) {
      const inView =
        vehicle.lon >= west - marginLon &&
        vehicle.lon <= east + marginLon &&
        vehicle.lat >= south - marginLat &&
        vehicle.lat <= north + marginLat;
      // The selected one is always built: the camera may have to go and find it.
      if (inView || vehicle.selected) visible.push(vehicle);
    }

    const elapsed = Math.min(1, Math.max(0, (nowMs - this.lastMs) / 1000));
    this.lastMs = nowMs;
    this.step++;
    const detail = detailFor(view.zoom, visible.length);
    const scale = sizeFactor(view.zoom);
    this.features.length = 0;
    for (let i = 0; i < visible.length; i++) this.draw(visible[i], detail, scale, elapsed, view);
    for (const [handle, rig] of this.rigs) if (rig.seen !== this.step) this.rigs.delete(handle);
    return this.collection;
  }

  /** Where a vehicle is drawn, for the camera that follows it. Null when it is not built. */
  poseOf(handle: number, out: VehiclePose): VehiclePose | null {
    const rig = this.rigs.get(handle);
    if (!rig || rig.type === 'marker' || rig.type === 'still') return null;
    out.lat = rig.lat;
    out.lon = rig.lon;
    out.heading = rig.drawnHeading;
    return out;
  }

  get size() {
    return this.rigs.size;
  }

  clear() {
    this.rigs.clear();
    this.features.length = 0;
  }

  private draw(vehicle: Vehicle3D, detail: Detail, scale: number, elapsed: number, view: View3D) {
    const { path } = vehicle;
    const type = bodyTypeOf(vehicle.kind, vehicle.body, path !== null || vehicle.heading !== null);
    let rig = this.rigs.get(vehicle.handle);
    const isNew = !rig;
    if (!rig || rig.type !== type || rig.detail !== detail || rig.late !== vehicle.late) {
      rig = this.create(vehicle, type, detail, rig?.heading ?? vehicle.heading ?? 0);
      this.rigs.set(vehicle.handle, rig);
    }
    rig.seen = this.step;
    if (!path && vehicle.heading !== null && !isNew) {
      const turn = ((vehicle.heading - rig.heading + 540) % 360) - 180;
      const limit = TURN_RATE * elapsed;
      rig.heading = (rig.heading + Math.max(-limit, Math.min(limit, turn)) + 360) % 360;
    }

    const moved =
      rig.path !== path ||
      rig.scale !== scale ||
      (path ? rig.along !== vehicle.along : rig.lat !== vehicle.lat || rig.lon !== vehicle.lon || rig.drawnHeading !== rig.heading);
    if (moved) {
      if (path) {
        poseOnPath(pose, rig.model, path, vehicle.along, scale);
        rig.heading = poseHeading(pose);
      } else {
        poseStraight(pose, rig.model, vehicle.lon, vehicle.lat, rig.heading, scale);
      }
      rig.lat = pose.originLat;
      rig.lon = pose.originLon;
      rig.along = vehicle.along;
      rig.path = path;
      rig.drawnHeading = rig.heading;
      for (let i = 0; i < rig.parts.length; i++) {
        writePart(rig.features[i].geometry.coordinates, rig.parts[i], pose, scale);
      }
    }
    const faded = vehicle.opacity < 1 ? 1 : 0;
    const selected = vehicle.selected ? 1 : 0;
    const resized = rig.scale !== scale;
    rig.scale = scale;
    for (let i = 0; i < rig.features.length; i++) {
      const { properties } = rig.features[i];
      if (resized) {
        properties.b = Math.round(rig.parts[i].base * scale * 100) / 100;
        properties.t = Math.round(rig.parts[i].top * scale * 100) / 100;
      }
      properties.f = faded;
      properties.x = selected;
      this.features.push(rig.features[i]);
    }
    rig.label.properties = vehicle.label as Record<string, unknown>;
    groundUnder(view, rig.lon, rig.lat, (rig.model.height + LABEL_GAP) * scale, rig.label.geometry.coordinates);
    this.features.push(rig.label);
  }

  private create(vehicle: Vehicle3D, type: BodyType, detail: Detail, heading: number): Rig {
    const model = bodyModel(type, detail);
    const parts = vehicle.late ? [...model.parts, lateBar(model)] : model.parts;
    return {
      type,
      detail,
      late: vehicle.late,
      model,
      parts,
      features: parts.map((part) => ({
        type: 'Feature',
        geometry: { type: 'MultiPolygon', coordinates: allocatePart(part) },
        properties: { h: vehicle.handle, k: part.name, b: part.base, t: part.top, f: 0, x: 0 },
      })),
      label: { type: 'Feature', geometry: { type: 'Point', coordinates: [vehicle.lon, vehicle.lat] }, properties: {} },
      heading,
      lat: NaN,
      lon: NaN,
      drawnHeading: heading,
      along: NaN,
      path: null,
      scale: 0,
      seen: 0,
    };
  }
}
