import { existsSync } from 'node:fs';
import type { Route } from '@/models/route';
import type { VehicleKind } from '@/models/vehicle';
import { VehicleFeatures } from '@/live/features';
import type { VehicleRecord } from '@/live/frame';
import { NO_FILTER } from '@/lib/networkFilter';
import { VehicleTracks } from '@/live/tracks';
import { PICTURE_ZOOM, VEHICLE_LAYERS, buildLayers } from '@/map/layers';
import { drawSprites, signSpriteName } from '@/map/sprites';
import { palettes } from '@/theme/tokens';

const record = (patch: Partial<VehicleRecord>): VehicleRecord => ({
  handle: 1, lat: 50, lon: 5, routeIndex: 0, delay: 0, positionTime: 1000, bearing: 0, speedKmh: null, crowding: 0, atStop: false, stale: false, estimated: false, body: 'unknown', ...patch,
});
const route = (patch: Partial<Route>) => ({ id: 'N1', index: 0, shortName: 'T1', longName: '', color: 'FFCD00', type: 3, ...patch }) as Route;

function propertiesOf(line: Route | undefined, patch: Partial<VehicleRecord> = {}) {
  const tracks = new VehicleTracks();
  tracks.apply({ kind: 'snapshot', feedTime: 1000, vehicles: [record(patch)], removed: [] }, 0, false);
  const context = { routeAt: () => line, scheme: 'light', palette: palettes.light, selected: null, focusRouteId: null, lateOnly: false, onlyRoutes: null, filter: NO_FILTER, now: 1000 } as const;
  return new VehicleFeatures().build(tracks, context).features[0].properties!;
}

describe('vehicle pictures on the map', () => {
  it.each<VehicleKind>(['bus', 'tram', 'metro', 'train'])('shows a %s as such', (kind) => {
    const { i } = propertiesOf(route({ kind }));
    expect(i).toBe(`picture-${kind}`);
    for (const file of [`map-${kind}@2x`, `web/map-${kind}`, `web/${kind}`, `${kind}@3x`]) expect(existsSync(`assets/vehicles/${file}.png`)).toBe(true);
  });

  it('falls back on the type of an older server, then on a bus', () => {
    expect(propertiesOf(route({ type: 0 })).i).toBe('picture-tram');
    expect(propertiesOf(undefined).i).toBe('picture-bus');
  });

  it('gives the lowered sign a nose only when the vehicle goes down the screen', () => {
    expect(propertiesOf(route({}), { bearing: 180 }).q).toBe(signSpriteName(2, 4));
    for (const bearing of [0, 90, 270]) expect(propertiesOf(route({}), { bearing }).q).toBe(signSpriteName(2, null));
    expect(Object.keys(drawSprites())).toContain(signSpriteName(2, null));
  });

  it('hands over from arrows and signs to pictures at one zoom', () => {
    const { vehicles } = buildLayers(palettes.light, 1);
    const layer = (id: string) => vehicles.find((item) => item.id === id)!;
    for (const id of ['vehicle-wedge', 'vehicle-sign']) expect(layer(id).maxzoom).toBe(PICTURE_ZOOM);
    for (const id of ['vehicle-picture', 'vehicle-picture-sign', 'vehicle-picture-arrow']) expect(layer(id).minzoom).toBe(PICTURE_ZOOM);
    expect(layer('vehicle-selected').maxzoom).toBe(layer('vehicle-picture-selected').minzoom);
    for (const id of VEHICLE_LAYERS) expect(layer(id)).toBeDefined();
  });
});
