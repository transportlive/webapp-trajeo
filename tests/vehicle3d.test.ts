import type { Feature, MultiPolygon, Point } from 'geojson';
import { buildPath, distanceMeters, projectOnPath } from '@/lib/geo';
import type { BodyModel, BodyType } from '@/map/vehicle3d/body';
import { bodyModel, bodyTypeOf, lateBar } from '@/map/vehicle3d/body';
import { FollowCamera, cameraFor3D } from '@/map/vehicle3d/followCamera';
import { fadeFlatLayers, insertLayers3D, buildLayers3D } from '@/map/vehicle3d/layers3d';
import type { Pose } from '@/map/vehicle3d/pose';
import { allocatePart, createPose, poseHeading, poseOnPath, poseStraight, writePart } from '@/map/vehicle3d/pose';
import type { Vehicle3D } from '@/map/vehicle3d/scene';
import { VehicleScene } from '@/map/vehicle3d/scene';
import type { View3D } from '@/map/vehicle3d/view';
import { groundUnder, metersPerPoint, sizeFactor, shows3D } from '@/map/vehicle3d/view';
import { buildLayers } from '@/map/layers';
import { palettes } from '@/theme/tokens';

const LAT = 50.4655;
const LON = 4.865;
const M_LAT = 1 / 111_194.93;
const M_LON = M_LAT / Math.cos((LAT * Math.PI) / 180);
/** Point at metres east and north of Namur. */
const at = (east: number, north: number): [number, number] => [LON + east * M_LON, LAT + north * M_LAT];
const TYPES: BodyType[] = ['unknown', 'standard', 'articulated', 'midi', 'metro', 'tram', 'train'];

/** 60 m to the north, then 60 m to the east. */
const corner = buildPath([at(0, 0), at(0, 60), at(60, 60)]);

const rearOf = (pose: Pose, model: BodyModel, i: number, scale = 1) => [
  pose.x[i] - pose.dx[i] * model.sections[i] * scale,
  pose.y[i] - pose.dy[i] * model.sections[i] * scale,
];

function extent(model: BodyModel, heading: number, scale = 1) {
  const pose = createPose();
  poseStraight(pose, model, LON, LAT, heading, scale);
  const part = model.parts.find(({ name }) => name === 'skirt' || name === 'plain')!;
  const coordinates = allocatePart(part);
  writePart(coordinates, part, pose, scale);
  const points = coordinates.flat(2);
  const range = (axis: number) => {
    const values = points.map((point) => point[axis]);
    return Math.max(...values) - Math.min(...values);
  };
  return { east: range(0) / M_LON, north: range(1) / M_LAT, coordinates };
}

describe('bodies', () => {
  test.each([
    ['unknown', 12, 2.55, 1],
    ['standard', 12, 2.55, 1],
    ['articulated', 18, 2.55, 2],
    ['midi', 9.27, 2.45, 1],
    ['metro', 22.88, 2.5, 2],
    ['tram', 45.4, 2.65, 7],
    ['train', 79.9, 2.82, 3],
  ] as const)('%s has its real size on the ground', (type, length, width, sections) => {
    const model = bodyModel(type, 'high');
    expect(model.sections).toHaveLength(sections);
    expect(model.length).toBeCloseTo(length, 5);
    const north = extent(model, 0);
    expect(north.north).toBeCloseTo(length, 1);
    expect(north.east).toBeCloseTo(width, 1);
    const east = extent(model, 90);
    expect(east.east).toBeCloseTo(length, 1);
    expect(east.north).toBeCloseTo(width, 1);
  });

  test('outlines are counter-clockwise, so both engines read them as separate outer rings', () => {
    for (const type of [...TYPES, 'still', 'marker'] as BodyType[]) {
      const model = bodyModel(type, 'high');
      for (const part of [...model.parts, lateBar(model)]) {
        for (const { points } of part.outlines) {
          let area = 0;
          for (let i = 0; i < points.length; i += 2) {
            const next = (i + 2) % points.length;
            // Right is the first axis and forward the second one, as east and north.
            area += points[i + 1] * points[next] - points[next + 1] * points[i];
          }
          expect(area).toBeGreaterThan(0);
        }
        if (part.name !== 'shadow') expect(part.top).toBeGreaterThan(part.base);
      }
    }
  });

  test('an unknown body is a simple bus: wheels, windows and a front, no door, joint or roof unit', () => {
    const names = bodyModel('unknown', 'high').parts.map(({ name }) => name);
    for (const name of ['wheel', 'glass', 'skirt', 'panel', 'display', 'headlight']) expect(names).toContain(name);
    for (const name of ['door', 'joint', 'unit', 'plain']) expect(names).not.toContain(name);
  });

  test('a bus without a known direction has no front', () => {
    const names = bodyModel('still', 'high').parts.map(({ name }) => name);
    for (const name of ['wheel', 'glass', 'skirt']) expect(names).toContain(name);
    for (const name of ['display', 'headlight', 'taillight', 'door']) expect(names).not.toContain(name);
  });

  test('kind and body select the model', () => {
    expect(bodyTypeOf('bus', 'unknown', true)).toBe('unknown');
    expect(bodyTypeOf('bus', 'articulated', true)).toBe('articulated');
    expect(bodyTypeOf('tram', 'unknown', true)).toBe('tram');
    expect(bodyTypeOf('metro', 'unknown', true)).toBe('metro');
    expect(bodyTypeOf('train', 'unknown', true)).toBe('train');
    expect(bodyTypeOf('bus', 'standard', false)).toBe('still');
    expect(bodyTypeOf('tram', 'unknown', false)).toBe('marker');
  });
});

describe('pose', () => {
  const pose = createPose();

  test('without a shape all sections stay in line', () => {
    const model = bodyModel('articulated', 'high');
    poseStraight(pose, model, LON, LAT, 90, 1);
    expect(pose.x[0]).toBeCloseTo(model.reference);
    expect(pose.x[1]).toBeCloseTo(model.reference - model.sections[0]);
    expect([pose.dx[1], pose.dy[1]]).toEqual([pose.dx[0], pose.dy[0]]);
  });

  test('the reported position stays on the vehicle, behind the front', () => {
    const model = bodyModel('standard', 'high');
    poseOnPath(pose, model, corner, 30, 1);
    expect(distanceMeters(pose.originLat, pose.originLon, LAT + 30 * M_LAT, LON)).toBeLessThan(0.01);
    expect(pose.y[0]).toBeCloseTo(model.reference, 3);
    expect(poseHeading(pose)).toBeCloseTo(0, 1);
  });

  test.each(['articulated', 'metro', 'tram'] as const)('%s bends in a corner, joined and at constant length', (type) => {
    const model = bodyModel(type, 'high');
    for (let along = 40; along < 115; along += 1.7) {
      poseOnPath(pose, model, corner, along, 1);
      for (let i = 0; i < model.sections.length; i++) {
        expect(Math.hypot(pose.dx[i], pose.dy[i])).toBeCloseTo(1, 9);
        if (i === 0) continue;
        const [x, y] = rearOf(pose, model, i - 1);
        expect(pose.x[i]).toBeCloseTo(x, 9);
        expect(pose.y[i]).toBeCloseTo(y, 9);
      }
    }
    const last = model.sections.length - 1;
    poseOnPath(pose, model, corner, 60 - model.reference - model.easing, 1);
    expect(pose.dy[0]).toBeCloseTo(1, 4);
    poseOnPath(pose, model, corner, 60 + model.length + model.easing, 1);
    expect(pose.dx[last]).toBeCloseTo(1, 4);
  });

  /** Unit steps left or right of the straight line, as a badly digitised shape has them. */
  const jagged = Array.from({ length: 160 }, (_, i) => at((i % 2) * 0.4, i * 0.5));
  const SHAPES: Record<string, [number, number][]> = {
    'a right-angle corner': [at(0, 0), at(0, 80), at(80, 80)],
    'a corner cut in steps of 30 cm': [
      at(0, 0),
      ...Array.from({ length: 11 }, (_, i) => at(3 - 3 * Math.cos((i * Math.PI) / 20), 80 + 3 * Math.sin((i * Math.PI) / 20))),
      at(80, 83),
    ],
    'a hairpin': [at(0, 0), at(0, 80), at(6, 80), at(6, 0)],
    'a way back on the same street': [at(0, 0), at(0, 80), at(0, 0)],
    'a short spur': [at(0, 0), at(0, 60), at(15, 60), at(0, 60), at(0, 140)],
    'two corners in a row': [at(0, 0), at(0, 60), at(5, 60), at(5, 140)],
    'doubled points and tiny steps back': [at(0, 0), at(0, 60), at(0, 60), at(0.1, 59.8), at(0, 60), at(70, 60)],
    'a jagged line': jagged,
  };
  const LIMITS = { articulated: 50, metro: 35, tram: 25, train: 12 };
  const turnBetween = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

  describe.each(Object.keys(SHAPES))('on %s', (name) => {
    test.each(['articulated', 'metro', 'tram'] as const)('%s stays joined, under its largest bend, and never jumps', (type) => {
      const model = bodyModel(type, 'high');
      const path = buildPath(SHAPES[name]);
      const total = path.cumulative.at(-1)!;
      const count = model.sections.length;
      let previous: number[] | null = null;
      let worst = 0;
      let jump = 0;
      let gap = 0;
      for (const scale of [1, 1.6]) {
        previous = null;
        for (let along = 0; along <= total; along += 0.1) {
          poseOnPath(pose, model, path, along, scale);
          const headings = Array.from({ length: count }, (_, i) => Math.atan2(pose.dx[i], pose.dy[i]));
          for (let i = 1; i < count; i++) {
            const [x, y] = rearOf(pose, model, i - 1, scale);
            gap = Math.max(gap, Math.hypot(pose.x[i] - x, pose.y[i] - y));
            worst = Math.max(worst, turnBetween(headings[i], headings[i - 1]));
          }
          if (previous) headings.forEach((heading, i) => (jump = Math.max(jump, turnBetween(heading, previous![i]))));
          previous = headings;
        }
      }
      expect(gap).toBeLessThan(1e-9);
      expect((worst * 180) / Math.PI).toBeLessThanOrEqual(LIMITS[type] + 1e-6);
      // Three degrees for ten centimetres.
      expect((jump * 180) / Math.PI).toBeLessThan(3);
    });
  });

  test.each(['articulated', 'metro', 'tram'] as const)('%s keeps to the street in a right-angle corner', (type) => {
    const model = bodyModel(type, 'high');
    const path = buildPath(SHAPES['a right-angle corner']);
    let away = 0;
    for (let along = 40; along < 150; along += 0.5) {
      poseOnPath(pose, model, path, along, 1);
      for (let i = 0; i < model.sections.length; i++) {
        const [x, y] = rearOf(pose, model, i);
        const lat = pose.originLat + y * pose.latPerMeter;
        const lon = pose.originLon + x * pose.lonPerMeter;
        away = Math.max(away, projectOnPath(path, lat, lon).offset);
      }
    }
    expect(away).toBeLessThan(type === 'articulated' ? 2.5 : 5);
  });

  test('a spur does not make the vehicle spin right round', () => {
    const model = bodyModel('standard', 'high');
    const path = buildPath(SHAPES['a short spur']);
    let turned = 0;
    let last = 0;
    for (let along = 0; along <= path.cumulative.at(-1)!; along += 0.1) {
      poseOnPath(pose, model, path, along, 1);
      const heading = Math.atan2(pose.dx[0], pose.dy[0]);
      turned += Math.atan2(Math.sin(heading - last), Math.cos(heading - last));
      last = heading;
    }
    expect(turned).toBeCloseTo(0, 3);
  });

  test('a turn is continuous: no section jumps between two steps', () => {
    const model = bodyModel('tram', 'high');
    let previous: number[] | null = null;
    for (let along = 20; along < 120; along += 0.1) {
      poseOnPath(pose, model, corner, along, 1);
      const headings = Array.from({ length: 7 }, (_, i) => Math.atan2(pose.dx[i], pose.dy[i]));
      if (previous) headings.forEach((heading, i) => expect(Math.abs(heading - previous![i])).toBeLessThan(0.1));
      previous = headings;
    }
  });

  test('before the start of the shape the vehicle stays straight', () => {
    poseOnPath(pose, bodyModel('tram', 'high'), corner, 0, 1);
    for (let i = 0; i < 7; i++) expect(pose.dy[i]).toBeCloseTo(1, 6);
  });

  test('rings are closed and written in place', () => {
    const model = bodyModel('standard', 'high');
    const part = model.parts[1];
    const target = allocatePart(part);
    const ring = target[0][0];
    const first = ring[0];
    poseStraight(pose, model, LON, LAT, 45, 1);
    writePart(target, part, pose, 1);
    expect(target[0][0]).toBe(ring);
    expect(ring[0]).toBe(first);
    expect(ring.at(-1)).toEqual(ring[0]);
  });
});

const view = (patch: Partial<View3D> = {}): View3D => ({
  bbox: [...at(-300, -300), ...at(300, 300)],
  center: { lat: LAT, lon: LON },
  zoom: 18,
  bearing: 0,
  pitch: 55,
  height: 844,
  ...patch,
});

describe('view', () => {
  test('size is exact from zoom 18 and never more than doubled', () => {
    expect(sizeFactor(18)).toBe(1);
    expect(sizeFactor(20)).toBe(1);
    expect(sizeFactor(16)).toBeCloseTo(1.9);
    for (let zoom = 15; zoom < 20; zoom += 0.1) expect(sizeFactor(zoom)).toBeGreaterThanOrEqual(sizeFactor(zoom + 0.1));
  });

  test('3D needs the switch and the zoom', () => {
    expect(shows3D(true, 17)).toBe(true);
    expect(shows3D(true, 14)).toBe(false);
    expect(shows3D(false, 17)).toBe(false);
  });

  test('the label moves away from the camera, by nothing when looking straight down on it', () => {
    const out = [0, 0];
    groundUnder(view({ pitch: 0 }), LON, LAT, 4, out);
    expect(out[0]).toBeCloseTo(LON, 7);
    expect(out[1]).toBeCloseTo(LAT, 7);
    groundUnder(view(), LON, LAT, 4, out);
    // 4 m at a pitch of 55 degrees: a little more than 4 * tan(55) = 5.7 m to the north.
    expect((out[1] - LAT) / M_LAT).toBeGreaterThan(5.7);
    expect((out[1] - LAT) / M_LAT).toBeLessThan(6.2);
  });

  test('scale of the map', () => expect(metersPerPoint(50, 16)).toBeCloseTo(0.767, 2));
});

const vehicle = (patch: Partial<Vehicle3D> = {}): Vehicle3D => ({
  handle: 1,
  lat: LAT,
  lon: LON,
  heading: 0,
  kind: 'bus',
  body: 'standard',
  path: null,
  along: 0,
  late: false,
  opacity: 1,
  selected: false,
  label: { h: 1, n: '4' },
  ...patch,
});
const named = (features: Feature[], name: string) =>
  features.filter(({ properties }) => properties?.k === name) as Feature<MultiPolygon>[];

describe('scene', () => {
  test('only vehicles in view are built, and forgotten when they leave', () => {
    const scene = new VehicleScene();
    const [lon, lat] = at(2000, 0);
    scene.build([vehicle(), vehicle({ handle: 2, lon, lat })], view(), 0);
    expect(scene.size).toBe(1);
    scene.build([vehicle({ lon, lat })], view(), 50);
    expect(scene.size).toBe(0);
    scene.build([vehicle({ lon, lat, selected: true })], view(), 100);
    expect(scene.size).toBe(1);
  });

  test('features are reused from one step to the next', () => {
    const scene = new VehicleScene();
    const first = [...scene.build([vehicle()], view(), 0).features];
    const second = scene.build([vehicle({ lat: LAT + M_LAT })], view(), 50).features;
    expect(second).toHaveLength(first.length);
    second.forEach((feature, i) => expect(feature).toBe(first[i]));
  });

  test('a late vehicle has a bar on its roof, not only another colour', () => {
    const scene = new VehicleScene();
    expect(named(scene.build([vehicle()], view(), 0).features, 'late')).toHaveLength(0);
    const [bar] = named(scene.build([vehicle({ late: true })], view(), 50).features, 'late');
    expect(bar.properties!.b).toBeGreaterThanOrEqual(3);
  });

  test('a rail vehicle without a known direction is a round marker', () => {
    const scene = new VehicleScene();
    const { features } = scene.build([vehicle({ heading: null, kind: 'tram' })], view(), 0);
    expect(named(features, 'display')).toHaveLength(0);
    expect(named(features, 'plain')[0].geometry.coordinates[0][0]).toHaveLength(17);
    expect(scene.poseOf(1, { lat: 0, lon: 0, heading: 0 })).toBeNull();
  });

  test('a new heading is reached by turning the short way', () => {
    const scene = new VehicleScene();
    const out = { lat: 0, lon: 0, heading: 0 };
    scene.build([vehicle({ heading: 350 })], view(), 0);
    scene.build([vehicle({ heading: 20 })], view(), 100);
    expect(scene.poseOf(1, out)!.heading).toBeCloseTo(2, 5);
    for (let ms = 200; ms <= 600; ms += 100) scene.build([vehicle({ heading: 20 })], view(), ms);
    expect(scene.poseOf(1, out)!.heading).toBeCloseTo(20, 5);
  });

  test('fittings are left out for a crowd or from far away', () => {
    const scene = new VehicleScene();
    expect(named(scene.build([vehicle()], view(), 0).features, 'wheel').length).toBeGreaterThan(0);
    expect(named(scene.build([vehicle()], view({ zoom: 16.5 }), 50).features, 'wheel')).toHaveLength(0);
    const crowd = Array.from({ length: 40 }, (_, i) => vehicle({ handle: i }));
    expect(named(scene.build(crowd, view(), 100).features, 'wheel')).toHaveLength(0);
  });

  test('heights follow the size when the zoom changes and the vehicle does not move', () => {
    const scene = new VehicleScene();
    const stopped = vehicle();
    const top = (zoom: number, ms: number) =>
      Math.max(...scene.build([stopped], view({ zoom }), ms).features.map(({ properties }) => properties!.t ?? 0));
    const exact = top(18, 0);
    expect(top(17.2, 50)).toBeCloseTo(exact * sizeFactor(17.2), 1);
    expect(top(18, 100)).toBe(exact);
  });

  test('the label is part of the same source', () => {
    const { features } = new VehicleScene().build([vehicle()], view(), 0);
    const label = features.at(-1) as Feature<Point>;
    expect(label.geometry.type).toBe('Point');
    expect(label.properties).toEqual({ h: 1, n: '4' });
  });
});

describe('camera', () => {
  const start = { center: { lat: LAT, lon: LON }, bearing: 350, pitch: 0, zoom: 16 };

  test('settles behind the vehicle by the short way', () => {
    const camera = new FollowCamera(false);
    camera.start(start);
    const first = camera.next({ lat: LAT, lon: LON, heading: 10 }, 0.05);
    expect(first.bearing).toBeGreaterThan(350);
    let pose = first;
    for (let i = 0; i < 200; i++) pose = camera.next({ lat: LAT, lon: LON, heading: 10 }, 0.05);
    expect(pose.bearing).toBeCloseTo(10, 1);
    expect(pose.pitch).toBeCloseTo(60, 1);
    expect(pose.center.lat).toBeGreaterThan(LAT);
  });

  test('with reduced motion the view does not turn for a small bend', () => {
    const camera = new FollowCamera(true);
    camera.start(start);
    expect(camera.next({ lat: LAT, lon: LON, heading: 10 }, 0.05).bearing).toBe(10);
    expect(camera.next({ lat: LAT, lon: LON, heading: 40 }, 0.05).bearing).toBe(10);
    expect(camera.next({ lat: LAT, lon: LON, heading: 100 }, 0.05).bearing).toBe(100);
  });

  test('the switch tilts the map, and back to north when off', () => {
    expect(cameraFor3D(true, 12)).toEqual({ pitch: 55, zoom: 17 });
    expect(cameraFor3D(true, 18.4).zoom).toBe(18.4);
    expect(cameraFor3D(false, 19)).toEqual({ pitch: 0, bearing: 0, zoom: 18 });
  });
});

describe('layers', () => {
  const flat = buildLayers(palettes.light, 1);
  const three = buildLayers3D(palettes.light, 'light', flat.vehicles.find(({ id }) => id === 'vehicle-sign')!);

  test('2D layers end where the bodies are opaque', () => {
    for (const layer of fadeFlatLayers(flat.vehicles)) expect(layer.maxzoom).toBeLessThanOrEqual(16.1);
  });

  test('streets, vehicles, buildings and place names are stacked in this order', () => {
    const base = [
      { id: 'street', type: 'symbol', source: 'openmaptiles', layout: { 'symbol-placement': 'line' } },
      { id: 'place', type: 'symbol', source: 'openmaptiles', layout: {} },
    ] as never[];
    const ids = insertLayers3D(base, three, 'light').map(({ id }) => id);
    expect(ids).toEqual(['street', 'vehicle-3d-shadow', 'vehicle-3d-ring', 'vehicle-3d', 'vehicle-3d-faded', 'app-buildings-3d', 'place']);
    expect(insertLayers3D([], three, 'light').map(({ id }) => id)).not.toContain('app-buildings-3d');
  });
});
