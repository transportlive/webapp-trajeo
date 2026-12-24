/** Lines, stops and patterns of every company, in one index space like the merged network of the server. */
import { readFileSync } from 'node:fs';
import type { Route } from '../../src/models/route.ts';
import type { Stop } from '../../src/models/stop.ts';
import type { VehicleKind } from '../../src/models/vehicle.ts';
import type { ShapePath } from '../../src/lib/geo.ts';
import { buildPath, decodePolyline, distanceMeters, projectOnPath } from '../../src/lib/geo.ts';
import { carriers } from './carriers.ts';
import { hash } from './http.ts';
import { readableName, splitPlatform, townOf } from './names.ts';
import type { HandmadeLine } from './otherNetworks.ts';
import { extraLine, otherLines } from './otherNetworks.ts';

interface Fixture {
  source: string;
  version: string;
  routes: [string, string, string, string | null, string | null, number][];
  patterns: { route: string; dir: number; headsign: string; shape: string; stops: [string, number][] }[];
  stops: Record<string, [string, number, number, 0 | 1 | 2]>;
}

const fixture = JSON.parse(readFileSync(new URL('./fixture.json', import.meta.url), 'utf8')) as Fixture;
export const { version } = fixture;

export interface Pattern {
  index: number;
  routeId: string;
  carrierId: string;
  kind: VehicleKind;
  dir: number;
  headsign: string;
  /** Null when the company publishes none. */
  shape: string | null;
  path: ShapePath;
  stops: { id: string; offset: number; along: number }[];
  duration: number;
  headway: number;
}

const TYPES: Record<VehicleKind, number> = { tram: 0, metro: 1, train: 2, bus: 3 };
const AREAS: Record<string, string> = { B: 'Brabant wallon', C: 'Charleroi', H: 'Hainaut', L: 'Liège-Verviers', N: 'Namur', X: 'Luxembourg' };
/** Shorter waits put more vehicles on the road: 30 gives several thousand of them. */
const HEADWAY = Number(process.env.MOCK_HEADWAY ?? 900);

export const routes: Route[] = fixture.routes.map(([id, shortName, longName, color, textColor, type], index) => ({
  index,
  id: `tec:${id}`,
  carrierId: 'tec',
  shortName,
  longName,
  color,
  textColor,
  type,
  kind: type === 0 ? 'tram' : type === 1 ? 'metro' : 'bus',
  area: AREAS[id[0]] ?? null,
}));

export const platforms = new Map<string, Stop>();
export const stations = new Map<string, Stop>();
const platformsOfStation = new Map<string, string[]>();

/** Town of each station, for the addresses made up around them. */
export const towns = new Map<string, string>();
const placesByName = new Map<string, string[]>();
/** Platforms of one name further apart than this are two places. */
const PLACE_METERS = 300;

/** Like the server: the platforms of a carrier with one name, near each other, are one station. */
function placeOf({ id, carrierId, name, lat, lon }: Pick<Stop, 'id' | 'carrierId' | 'name' | 'lat' | 'lon'>): string {
  const key = `${carrierId}/${name}`;
  const known = placesByName.get(key) ?? [];
  const near = known.find((place) => platformIdsOf(place).some((member) => {
    const other = platforms.get(member)!;
    return distanceMeters(lat, lon, other.lat, other.lon) <= PLACE_METERS;
  }));
  if (near) return near;
  const [carrier, own] = id.split(/:(.*)/s);
  const place = `${carrier}:place-${own}`;
  placesByName.set(key, [...known, place]);
  return place;
}

/** `station`: when the operator publishes one. */
function addStop(stop: Omit<Stop, 'kind' | 'kinds'>, station = platforms.get(stop.id)?.parentId ?? placeOf(stop)) {
  if (!platforms.has(stop.id)) {
    platforms.set(stop.id, { ...stop, kind: 'stop', parentId: station, kinds: [] });
    platformsOfStation.set(station, [...(platformsOfStation.get(station) ?? []), stop.id]);
  }
  if (!stations.has(station)) stations.set(station, { ...stop, id: station, kind: 'station', parentId: null, platform: null, kinds: [] });
}
/** Stations had one platform before: "tec:s-1" now leads to the place where platform "tec:1" is. */
const currentId = (id: string) => (/:s-/.test(id) ? (platforms.get(id.replace(':s-', ':'))?.parentId ?? id) : id);
export const stopById = (id: string) => platforms.get(id) ?? stations.get(currentId(id));
export const platformIdsOf = (id: string) => (platforms.has(id) ? [id] : (platformsOfStation.get(currentId(id)) ?? []));

for (const [key, [raw, lat, lon, wheelchair]] of Object.entries(fixture.stops)) {
  const id = `tec:${key}`;
  addStop({ id, carrierId: 'tec', ...splitPlatform(readableName(raw)), lat, lon, wheelchair });
  const town = townOf(raw);
  if (town) towns.set(platforms.get(id)!.parentId!, town);
}

export const patterns: Pattern[] = fixture.patterns.map((pattern, index) => {
  const path = buildPath(decodePolyline(pattern.shape));
  let last = 0;
  const stops = pattern.stops.map(([id, offset]) => {
    const [, lat, lon] = fixture.stops[id];
    last = Math.max(last, projectOnPath(path, lat, lon).along);
    return { id: `tec:${id}`, offset, along: last };
  });
  const routeId = `tec:${pattern.route}`;
  const kind = routes.find((route) => route.id === routeId)!.kind!;
  return { index, routeId, carrierId: 'tec', kind, dir: pattern.dir, headsign: readableName(pattern.headsign), shape: pattern.shape, path, stops, duration: stops[stops.length - 1].offset, headway: HEADWAY };
});

function addLine(line: HandmadeLine) {
  const { carrier, kind } = line;
  const routeId = `${carrier}:${line.id}`;
  const shortName = kind === 'train' ? line.id.split('-')[0] : line.id;
  routes.push({ index: routes.length, id: routeId, carrierId: carrier, shortName, longName: line.name, color: line.color, textColor: line.textColor, type: TYPES[kind], kind, area: null });
  for (const dir of [0, 1]) {
    const way = dir ? [...line.stops].reverse() : line.stops;
    const path = buildPath(way.map(({ lat, lon }): [number, number] => [lon, lat]));
    let time = 0;
    const stops = way.map((stop, i) => {
      const before = way[i - 1];
      const meters = before ? distanceMeters(before.lat, before.lon, stop.lat, stop.lon) : 0;
      if (before) time += Math.round(meters / (line.speed / 3.6)) + 45;
      const key = stop.name.toLowerCase().replace(/[^\p{L}\d]+/gu, '-');
      // Trains have numbered tracks. Elsewhere each line has its own stop by direction.
      const track = kind === 'train' ? String(1 + (hash(`${routeId} ${dir} ${key}`) % 8)) : null;
      const id = track ? `${carrier}:${key}_${track}` : `${carrier}:${key}-${line.id}${dir ? 'b' : 'a'}`;
      const side = track ? 0 : dir * 0.00012;
      addStop({ id, carrierId: carrier, name: stop.name, lat: stop.lat + side, lon: stop.lon + side, wheelchair: kind === 'bus' ? 0 : 1, platform: track }, track ? `${carrier}:S${key}` : undefined);
      return { id, offset: time, along: path.cumulative[i] };
    });
    patterns.push({
      index: patterns.length,
      routeId,
      carrierId: carrier,
      kind,
      dir,
      headsign: way[way.length - 1].name,
      shape: null,
      path,
      stops,
      duration: time,
      headway: process.env.MOCK_HEADWAY ? Math.min(line.headway, HEADWAY) : line.headway,
    });
  }
}

const known = new Set(carriers.map(({ id }) => id));
for (const line of [...otherLines, extraLine]) if (known.has(line.carrier)) addLine(line);

/** What serves a stop is only known once every line is there. */
for (const { stops, kind } of patterns) {
  for (const { id } of stops) {
    const stop = platforms.get(id)!;
    for (const item of [stop, stations.get(stop.parentId!)!]) if (!item.kinds!.includes(kind)) item.kinds!.push(kind);
  }
}
for (const stop of [...platforms.values(), ...stations.values()]) if (stop.kinds!.length === 0) stop.kinds!.push('bus');

export const routeById = new Map(routes.map((route) => [route.id, route]));
