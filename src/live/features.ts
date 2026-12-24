import type { FeatureCollection, Feature, Point } from 'geojson';
import type { Route } from '@/api/types';
import type { VehicleProperties } from '@/map/layers';
import { gapColors } from '@/map/layers';
import { directionOf, signSpriteName } from '@/map/sprites';
import { kindOfRoute } from '@/lib/network';
import { delayMinutes, delayState, freshnessOf } from '@/lib/time';
import type { Palette, Scheme } from '@/theme/tokens';
import { getSignColors } from '@/theme/signColors';
import type { Track, VehicleTracks } from './tracks';

export interface FeatureContext {
  routeAt: (index: number) => Route | undefined;
  scheme: Scheme;
  palette: Palette;
  selected: number | null;
  /** Dims every other line. */
  focusRouteId: string | null;
  lateOnly: boolean;
  onlyRoutes: Set<string> | null;
  /** Service clock, seconds. Null in the past mode, where age has no meaning. */
  now: number | null;
}

type VehicleFeature = Feature<Point, VehicleProperties>;

/**
 * Turns tracks into the single GeoJSON source of the map. Features are kept
 * and only their coordinates change between two fixes.
 */
export class VehicleFeatures {
  private readonly cache = new Map<number, { feature: VehicleFeature; revision: number; ageBand: string }>();
  private readonly colors = new Map<string, ReturnType<typeof getSignColors>>();
  private context: FeatureContext | null = null;

  build(tracks: VehicleTracks, context: FeatureContext): FeatureCollection {
    if (this.contextChanged(context)) {
      this.cache.clear();
      this.colors.clear();
    }
    this.context = context;
    const features: VehicleFeature[] = [];
    for (const [handle, track] of tracks.tracks) {
      const freshness = context.now === null ? 'live' : freshnessOf(context.now - track.record.positionTime);
      if (freshness === 'lost' && handle !== context.selected) continue;
      const route = context.routeAt(track.record.routeIndex);
      if (context.onlyRoutes && !(route && context.onlyRoutes.has(route.id))) continue;
      const state = delayState(track.record.delay);
      if (context.lateOnly && state !== 'late' && state !== 'veryLate') continue;
      const ageBand = track.record.stale && freshness === 'live' ? 'aging' : freshness;
      let entry = this.cache.get(handle);
      if (!entry || entry.revision !== track.revision || entry.ageBand !== ageBand) {
        entry = { feature: this.create(handle, track, route, context, ageBand), revision: track.revision, ageBand };
        this.cache.set(handle, entry);
      }
      const coordinates = entry.feature.geometry.coordinates;
      coordinates[0] = track.lon;
      coordinates[1] = track.lat;
      features.push(entry.feature);
    }
    if (this.cache.size > tracks.tracks.size + 200) {
      for (const handle of this.cache.keys()) if (!tracks.tracks.has(handle)) this.cache.delete(handle);
    }
    return { type: 'FeatureCollection', features };
  }

  private contextChanged(next: FeatureContext): boolean {
    const previous = this.context;
    return (
      !previous ||
      previous.scheme !== next.scheme ||
      previous.selected !== next.selected ||
      previous.focusRouteId !== next.focusRouteId ||
      previous.routeAt !== next.routeAt
    );
  }

  private create(handle: number, track: Track, route: Route | undefined, context: FeatureContext, ageBand: string): VehicleFeature {
    const { record } = track;
    const state = delayState(record.delay);
    const label = route?.shortName ?? '?';
    const gap =
      state === 'late' || state === 'veryLate'
        ? ` +${delayMinutes(record.delay!)}`
        : state === 'early'
          ? ` ‹${delayMinutes(record.delay!)}`
          : '';
    const colorKey = route?.color ?? '';
    let sign = this.colors.get(colorKey);
    if (!sign) {
      sign = getSignColors(route?.color, context.scheme);
      this.colors.set(colorKey, sign);
    }
    const fresh = ageBand === 'live' || ageBand === 'aging';
    const selected = handle === context.selected;
    const dimmed = !selected && context.focusRouteId !== null && route?.id !== context.focusRouteId;
    const heading = fresh ? track.heading : null;
    const late = state === 'late' || state === 'veryLate';
    const direction = heading === null ? null : directionOf(heading);
    const length = label.length + gap.length;
    const outline = state === 'veryLate' ? gapColors.late : state === 'unknown' ? context.palette.lineControl : sign.outline;
    return {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [track.lon, track.lat] },
      properties: {
        h: handle,
        n: label,
        d: gap,
        s: signSpriteName(length, direction),
        w: heading === null ? 'dot' : late ? 'wedge-late' : 'wedge',
        i: `picture-${kindOfRoute(route)}`,
        q: signSpriteName(length, direction !== null && direction >= 3 && direction <= 5 ? direction : null),
        c: sign.body === context.palette.signBody ? sign.text : sign.body,
        b: sign.body,
        t: sign.text,
        o: outline ?? sign.body,
        ow: outline ? 3 : 0,
        dc: late ? gapColors.late : state === 'early' ? gapColors.early : gapColors.none,
        r: heading ?? 0,
        l: late ? 1 : 0,
        a: dimmed ? 0.4 : ageBand === 'live' ? 1 : ageBand === 'aging' ? 0.6 : 0.35,
        p: (dimmed ? 4 : 0) + (late ? 0 : 1),
        x: selected ? 1 : 0,
      },
    };
  }
}
