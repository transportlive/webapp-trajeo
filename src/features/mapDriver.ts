import type { FeatureCollection } from 'geojson';
import { api } from '@/api';
import { LIVE_URL, UPDATE_3D_MS } from '@/config';
import { loadConfig, mapBounds } from '@/features/config';
import { loadRoutes, network } from '@/features/network';
import { view3d } from '@/features/view3d';
import { inBackground, onAppState } from '@/lib/appActive';
import { connectivity } from '@/api/client';
import { serviceNow } from '@/lib/clock';
import type { Bbox, LatLon } from '@/lib/geo';
import { decodePolyline, distanceMeters } from '@/lib/geo';
import type { NetworkFilter } from '@/lib/networkFilter';
import { NO_FILTER, passes } from '@/lib/networkFilter';
import type { Rect } from '@/lib/visibleArea';
import { sightTest, tiltedSightTest } from '@/lib/visibleArea';
import { createStore } from '@/lib/store';
import { delayState, freshnessOf } from '@/lib/time';
import { FrameBatch } from '@/live/batch';
import type { LiveState } from '@/live/connection';
import { LiveConnection } from '@/live/connection';
import type { FeatureContext } from '@/live/features';
import { VehicleFeatures } from '@/live/features';
import type { LiveFrame } from '@/live/frame';
import { UNKNOWN_ROUTE_INDEX } from '@/live/frame';
import { VehicleTracks, frameIntervalMs, slideOf } from '@/live/tracks';
import type { LiveMapHandle, MapPadding, Vehicle3DModule } from '@/map/types';
import { palettes } from '@/theme/tokens';

/** What the screens may show about the stream. Updated per frame, not per animation step. */
export const liveStatus = createStore({
  state: 'idle' as LiveState,
  feedTime: 0,
  /** Vehicles in sight that pass the filters: not those under the sheet or the status card. */
  visible: 0,
  hasFrame: false,
});

type DriverContext = Omit<FeatureContext, 'now'>;

const OLD_FRAME_SECONDS = 90;

/** A card one digit wider must not change the count, which would change the card again. */
const WIDTH_TOLERANCE_PX = 16;

/** Ages change even when nothing moves: redraw at this pace at least. */
const AGE_REFRESH_MS = 10_000;

/** While the camera follows a vehicle, only a few are drawn and each step is seen from close. */
const CHASE_UPDATE_MS = 33;
/** The 2D signs are almost invisible in 3D: they only have to be right when they come back. */
const FLAT_UPDATE_MS = 1_000;
/** Time for the camera to catch up with the vehicle it follows. */
const EYE_SECONDS = 0.2;
/** Streets are asked for the lines in view, one at a time, up to this many each time the 3D view opens. */
const MAX_SHAPE_REQUESTS = 30;
/** After a failure the vehicles go without their street for a while. */
const SHAPE_RETRY_MS = 30_000;

interface Three {
  module: Vehicle3DModule;
  scene: InstanceType<Vehicle3DModule['LiveScene']>;
  pacer: InstanceType<Vehicle3DModule['UpdatePacer']>;
}

interface Chase {
  handle: number;
  padding: MapPadding;
  reducedMotion: boolean;
  approachMs: number;
  /** Start of the follow camera, after the approach. Null until the vehicle is known. */
  startAt: number | null;
  camera: InstanceType<Vehicle3DModule['FollowCamera']> | null;
  eye: LatLon | null;
}

/**
 * Owns the vehicles of the map outside React: receives frames, moves the
 * vehicles between fixes and pushes one GeoJSON source to the map.
 */
class MapDriver {
  private readonly live = new VehicleTracks();
  private readonly past = new VehicleTracks();
  private readonly features = new VehicleFeatures();
  private map: LiveMapHandle | null = null;
  private view: { bbox: Bbox; zoom: number } | null = null;
  private readonly covers = new Map<string, Rect>();
  private size = { width: 0, height: 0 };
  private visible = false;
  private showingPast = false;
  private routes: string[] | null = null;
  private wanted = NO_FILTER;
  private animate = true;
  private dirty = false;
  private lastDraw = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private frameListeners = new Set<() => void>();
  private refreshing = false;
  private three: Three | null = null;
  private chase: Chase | null = null;
  private frameRequest: number | null = null;
  private lastFrameAt = 0;
  private lastFlat = 0;
  private readonly shapesAsked = new Set<string>();
  private shapesBusy = false;
  private shapesPausedUntil = 0;
  private context: DriverContext = {
    routeAt: network.get().at,
    scheme: 'light',
    palette: palettes.light,
    selected: null,
    focusRouteId: null,
    lateOnly: false,
    onlyRoutes: null,
    filter: NO_FILTER,
  };
  private readonly batch = new FrameBatch((frame) => this.receive(frame));
  private readonly connection = new LiveConnection({
    url: LIVE_URL,
    bounds: mapBounds,
    onFrame: (frame) => this.batch.add(frame),
    onState: (state) => {
      if (state !== 'open') this.batch.drop();
      liveStatus.set({ state });
      if (state === 'open') connectivity.set({ offline: false });
      // Route indexes belong to one version of the network: check it on each connection.
      if (state === 'open') void loadRoutes().catch(() => {});
    },
  });

  constructor() {
    network.subscribe(() => this.setContext({ routeAt: network.get().at }));
    onAppState(() => this.updateActivity());
    view3d.subscribe(() => this.setThree(view3d.get().three));
  }

  attach(map: LiveMapHandle | null) {
    if (map === this.map) return;
    this.map = map;
    this.invalidate();
  }

  setVisible(visible: boolean) {
    this.visible = visible;
    this.updateActivity();
  }

  setView(bbox: Bbox, zoom: number) {
    this.view = { bbox, zoom };
    this.connection.setView(bbox, this.routes, this.wanted);
    this.count();
    this.schedule();
  }

  setSize(width: number, height: number) {
    this.size = { width, height };
    this.count();
  }

  /** Declares a part of the map hidden by something drawn over it. */
  setCover(name: string, rect: Rect | null) {
    const known = this.covers.get(name);
    const same = rect && known && rect.left === known.left && rect.top === known.top && rect.bottom === known.bottom;
    if (same && Math.abs(rect.right - known.right) < WIDTH_TOLERANCE_PX) return;
    if (rect) this.covers.set(name, rect);
    else if (!this.covers.delete(name)) return;
    this.count();
  }

  /** Narrows the stream to some routes (the whole line, wherever the map looks), or to some carriers and kinds. */
  setStream(routes: string[] | null, filter: NetworkFilter) {
    this.routes = routes;
    this.wanted = filter;
    if (this.view) this.connection.setView(this.view.bbox, routes, filter);
  }

  setAnimated(animate: boolean) {
    this.animate = animate;
  }

  setContext(patch: Partial<DriverContext>) {
    this.context = { ...this.context, ...patch };
    this.count();
    this.invalidate();
  }

  setShapes(routeId: string, shapes: [number, number][][]) {
    const route = network.get().byId.get(routeId);
    if (!route) return;
    this.live.addShapes(route.index, shapes);
    this.invalidate();
  }

  /** The camera moves in 3D: the labels depend on it, and new vehicles come into view. */
  cameraMoved() {
    if (!this.three) return;
    this.dirty = true;
    this.schedule(Math.max(0, this.drawInterval() - (performance.now() - this.lastDraw)));
  }

  /** Vehicle nearest to a point, to go where there is something to see. */
  nearest({ lat, lon }: LatLon): LatLon | null {
    let best: LatLon | null = null;
    let bestDistance = Infinity;
    const now = serviceNow();
    for (const track of this.tracks.tracks.values()) {
      // Too old: it is no longer drawn.
      if (!this.showingPast && freshnessOf(now - track.record.positionTime) === 'lost') continue;
      const distance = distanceMeters(lat, lon, track.lat, track.lon);
      if (distance >= bestDistance) continue;
      bestDistance = distance;
      best = track;
    }
    return best && { lat: best.lat, lon: best.lon };
  }

  /** Follows a vehicle from behind, in 3D. The returned function stops it. */
  follow3D(handle: number, options: { padding: MapPadding; reducedMotion: boolean; approachMs: number }): () => void {
    const chase: Chase = { handle, ...options, startAt: null, camera: null, eye: null };
    this.chase = chase;
    this.runFrames();
    return () => {
      if (this.chase === chase) this.chase = null;
    };
  }

  private setThree(module: Vehicle3DModule | null) {
    if (this.three?.module === module || (!module && !this.three)) return;
    this.three = module && { module, scene: new module.LiveScene(), pacer: new module.UpdatePacer() };
    this.lastFlat = 0;
    this.shapesAsked.clear();
    if (!module) this.chase = null;
    this.count();
    this.invalidate();
    this.runFrames();
  }

  private drawInterval() {
    const zoom = this.view?.zoom ?? 8;
    return this.three?.module.shows3D(true, zoom) ? this.interval3D() : frameIntervalMs(zoom);
  }

  private interval3D() {
    const base = this.chase ? Math.min(CHASE_UPDATE_MS, UPDATE_3D_MS) : UPDATE_3D_MS;
    return this.three?.pacer.interval(base) ?? base;
  }

  /** Runs only while something moves in 3D: measures the images and moves the camera. */
  private runFrames() {
    if (this.frameRequest !== null || !this.three || !this.visible) return;
    this.lastFrameAt = performance.now();
    const step = () => {
      this.frameRequest = null;
      const three = this.three;
      if (!three || !this.visible || !(this.chase || this.tracks.animating)) return;
      const now = performance.now();
      const elapsed = now - this.lastFrameAt;
      this.lastFrameAt = now;
      three.pacer.frame(elapsed);
      if (this.chase) this.moveCamera(three, this.chase, now, Math.min(0.2, elapsed / 1000));
      this.frameRequest = requestAnimationFrame(step);
    };
    this.frameRequest = requestAnimationFrame(step);
  }

  private moveCamera(three: Three, chase: Chase, now: number, elapsed: number) {
    const track = this.tracks.tracks.get(chase.handle);
    if (!track || !this.map) return;
    if (chase.startAt === null) {
      const { pitch, zoom } = three.module.cameraFor3D(true, this.zoom);
      this.map.moveTo({ lat: track.lat, lon: track.lon, zoom, pitch, padding: chase.padding, durationMs: chase.approachMs });
      chase.startAt = now + chase.approachMs + 50;
      return;
    }
    if (now < chase.startAt) return;
    const pose = three.scene.poseOf(chase.handle, { lat: 0, lon: 0, heading: 0 });
    if (!pose) return;
    if (!chase.camera) {
      const camera = this.map.camera();
      if (!camera) return;
      chase.camera = new three.module.FollowCamera(chase.reducedMotion);
      chase.camera.start(camera);
      chase.eye = { lat: pose.lat, lon: pose.lon };
    }
    const eye = chase.eye!;
    const part = chase.reducedMotion ? 1 : 1 - Math.exp(-elapsed / EYE_SECONDS);
    eye.lat += (pose.lat - eye.lat) * part;
    eye.lon += (pose.lon - eye.lon) * part;
    this.map.jumpTo(chase.camera.next({ ...eye, heading: pose.heading }, elapsed), chase.padding);
  }

  /** Without the street, a long bus stays straight in the bends and cuts the corners. */
  private async loadShapes(tracks: VehicleTracks) {
    if (this.shapesBusy || this.shapesAsked.size >= MAX_SHAPE_REQUESTS || !this.view || performance.now() < this.shapesPausedUntil) return;
    const [west, south, east, north] = this.view.bbox;
    this.shapesBusy = true;
    let asking = '';
    try {
      for (const { record, lat, lon } of tracks.tracks.values()) {
        if (lon < west || lon > east || lat < south || lat > north) continue;
        const route = this.context.routeAt(record.routeIndex);
        if (!route || this.shapesAsked.has(route.id)) continue;
        asking = route.id;
        this.shapesAsked.add(asking);
        const { directions } = await api.route(route.id);
        this.setShapes(route.id, directions.flatMap(({ shape }) => (shape ? [decodePolyline(shape)] : [])));
        if (!this.three || this.shapesAsked.size >= MAX_SHAPE_REQUESTS) return;
      }
    } catch {
      // The vehicles are then drawn with the heading of the feed.
      this.shapesAsked.delete(asking);
      this.shapesPausedUntil = performance.now() + SHAPE_RETRY_MS;
    } finally {
      this.shapesBusy = false;
    }
  }

  /** Shows a recorded frame instead of the live ones. Null goes back to live. */
  showPast(frame: LiveFrame | null, on = true) {
    this.showingPast = on;
    if (frame) this.past.replay(frame, null, frame.feedTime, performance.now(), null);
    else this.past.clear();
    this.afterPast();
  }

  /** Shows a recording at a moment between two frames. `speed` is null when it stands still. */
  replay(from: LiveFrame, to: LiveFrame | null, at: number, speed: number | null) {
    this.showingPast = true;
    // With reduced motion the vehicles change place once per frame.
    this.past.replay(from, to, this.animate ? at : from.feedTime, performance.now(), this.animate ? speed : null);
    this.afterPast();
  }

  private afterPast() {
    this.updateActivity();
    this.count();
    this.invalidate();
  }

  get zoom() {
    return this.view?.zoom ?? 0;
  }

  get bbox() {
    return this.view?.bbox ?? null;
  }

  /** Known position of a vehicle, latest fix. */
  positionOf(handle: number) {
    return this.live.tracks.get(handle)?.record ?? null;
  }

  /** Where a vehicle is drawn now, where it is heading on screen, and for how long. */
  motionOf(handle: number) {
    const track = this.live.tracks.get(handle);
    return track ? slideOf(track, performance.now()) : null;
  }

  /** Any fresh vehicle on screen, for the page that explains the data. */
  anyHandle(): number | null {
    for (const [handle, { record }] of this.live.tracks) if (!record.stale && !record.estimated && record.delay !== null) return handle;
    return this.live.tracks.keys().next().value ?? null;
  }

  onFrame(listener: () => void) {
    this.frameListeners.add(listener);
    return () => {
      this.frameListeners.delete(listener);
    };
  }

  private receive(frame: LiveFrame) {
    // In a replay loop the service clock jumps back: ask for the time again.
    const jumped = frame.feedTime > serviceNow() + 30 || frame.feedTime < this.live.feedTime - 30;
    // The loop may also have restarted between the first answer and the first frame.
    const oldFirst = this.live.feedTime === 0 && serviceNow() - frame.feedTime > OLD_FRAME_SECONDS;
    if (jumped || oldFirst) this.resync();
    if (frame.vehicles.some((vehicle) => vehicle.routeIndex !== UNKNOWN_ROUTE_INDEX && !this.context.routeAt(vehicle.routeIndex))) {
      void loadRoutes().catch(() => {});
    }
    this.live.apply(frame, performance.now(), this.animate);
    liveStatus.set({ feedTime: frame.feedTime, hasFrame: true });
    this.count();
    // Changes can come faster than what is worth drawing from this far. A new area never waits.
    this.dirty = true;
    this.schedule(frame.kind === 'snapshot' ? 0 : Math.max(0, this.drawInterval() - (performance.now() - this.lastDraw)));
    this.frameListeners.forEach((listener) => listener());
  }

  private resync() {
    if (this.refreshing) return;
    this.refreshing = true;
    loadConfig()
      .catch(() => {})
      .finally(() => {
        this.refreshing = false;
        this.invalidate();
      });
  }

  private updateActivity() {
    const active = this.visible && !inBackground();
    if (active && !this.showingPast) this.connection.start();
    else this.connection.stop();
    if (active) {
      this.schedule();
      this.runFrames();
    }
    else if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private get tracks() {
    return this.showingPast ? this.past : this.live;
  }

  private count() {
    if (!this.view) return;
    const covered = { ...this.size, rects: [...this.covers.values()] };
    const camera = this.three ? this.map?.camera() : null;
    const inSight = camera && covered.width > 0 ? tiltedSightTest(camera, covered) : sightTest(this.view.bbox, covered);
    const { lateOnly, onlyRoutes, filter, routeAt } = this.context;
    const now = serviceNow();
    let visible = 0;
    for (const { record, lat, lon } of this.tracks.tracks.values()) {
      if (!inSight(lat, lon)) continue;
      if (!this.showingPast && freshnessOf(now - record.positionTime) === 'lost') continue;
      const state = delayState(record.delay);
      if (lateOnly && state !== 'late' && state !== 'veryLate') continue;
      const route = routeAt(record.routeIndex);
      if (onlyRoutes && !onlyRoutes.has(route?.id ?? '')) continue;
      if (!passes(filter, route)) continue;
      visible++;
    }
    liveStatus.set({ visible });
  }

  private invalidate() {
    this.dirty = true;
    this.schedule(0);
  }

  private schedule(delay?: number) {
    if (!this.map || !this.visible || inBackground()) return;
    if (this.timer) {
      if (delay === undefined) return;
      clearTimeout(this.timer);
    }
    const wait = delay ?? (this.tracks.animating ? this.drawInterval() : AGE_REFRESH_MS);
    this.timer = setTimeout(() => this.draw(), wait);
  }

  /** Returns true when the 2D signs do not have to be drawn at this step. */
  private draw3D(flat: FeatureCollection, now: number): boolean {
    const camera = this.three && this.map?.camera();
    if (!this.three || !camera || !this.three.module.shows3D(true, camera.zoom)) return false;
    this.map!.setVehicles3D(this.three.scene.build(flat, this.tracks.tracks, this.context.routeAt, camera, now));
    void this.loadShapes(this.tracks);
    if (now - this.lastFlat < FLAT_UPDATE_MS) return true;
    this.lastFlat = now;
    return false;
  }

  private draw() {
    this.timer = null;
    const now = performance.now();
    const moved = this.tracks.sample(now);
    if (moved || this.dirty || now - this.lastDraw >= AGE_REFRESH_MS) {
      this.dirty = false;
      this.lastDraw = now;
      const flat = this.features.build(this.tracks, { ...this.context, now: this.showingPast ? null : serviceNow() });
      if (!this.draw3D(flat, now)) this.map?.setVehicles(flat);
    }
    if (this.tracks.animating) this.runFrames();
    this.schedule();
  }
}

export const mapDriver = new MapDriver();

/** Area on screen, null before the first render of the map. */
export const viewBbox = () => mapDriver.bbox;
