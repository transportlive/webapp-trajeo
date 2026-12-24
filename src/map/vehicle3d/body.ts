/**
 * Bodies of the vehicles, in metres. A body is a list of parts; each part is
 * one colour between two heights and holds one or more flat outlines.
 *
 * Local frame of a section: x runs forward from its front end (so it is
 * negative inside the section), y runs to the right.
 *
 * Overall sizes come from public data sheets:
 * - standard, articulated: 12 and 18 m, 2.55 m wide (Solaris Urbino 12 and 18 data sheets);
 * - midi: 9.27 m, 2.45 m wide (Solaris Urbino 9 LE data sheet);
 * - metro: 22.88 m, 2.50 m wide, six axles (BN cars of the Charleroi light metro);
 * - tram: 45.4 m, 2.65 m wide, 3.60 m high, seven modules (CAF Urbos 100 of Liège).
 * The split of the rail vehicles into sections and all fittings are estimates.
 *
 * Largest bend of one joint, in degrees:
 * - articulated bus: 50, just under the mechanical stop of a bus joint (52 to 53.5 degrees,
 *   ATG "Limbo" data sheet, hubner-group.com, 2023);
 * - tram 25 and metro 35: estimates, from the length of a section in a curve of about 18 m, the
 *   smallest radius given for a short Urbos 100, and a small margin.
 */

import type { BusBody, VehicleKind } from '@/models/vehicle';

export type { BusBody, VehicleKind };
export type BodyType = BusBody | 'tram' | 'metro' | 'train' | 'marker';
export type Detail = 'low' | 'high';

export type PartName =
  | 'shadow'
  | 'wheel'
  | 'skirt'
  | 'panel'
  | 'glass'
  | 'door'
  | 'roof'
  | 'unit'
  | 'joint'
  | 'display'
  | 'headlight'
  | 'taillight'
  | 'late'
  | 'plain'
  | 'plainRoof';

/** One flat outline, counter-clockwise seen from above. */
export interface Outline {
  section: number;
  /** x, y pairs, not closed. */
  points: Float64Array;
}

export interface Part {
  name: PartName;
  base: number;
  top: number;
  outlines: Outline[];
}

export interface BodyModel {
  type: BodyType;
  /** Length of each rigid section, front to rear. */
  sections: number[];
  length: number;
  width: number;
  height: number;
  /** Distance from the front end to the reported position. */
  reference: number;
  /** Largest angle between two sections, degrees. */
  maxBend: number;
  /** Metres before and after a corner over which the turn is spread. An estimate. */
  easing: number;
  parts: Part[];
}

const BENDS: Record<BodyType, Pick<BodyModel, 'maxBend' | 'easing'>> = {
  unknown: { maxBend: 0, easing: 4 },
  marker: { maxBend: 0, easing: 4 },
  standard: { maxBend: 0, easing: 4 },
  midi: { maxBend: 0, easing: 4 },
  articulated: { maxBend: 50, easing: 7 },
  metro: { maxBend: 35, easing: 14 },
  tram: { maxBend: 25, easing: 14 },
  train: { maxBend: 12, easing: 26 },
};

/** The position unit usually sits near the driver. The feed does not say where. */
const REFERENCE = 2.5;
/** Fittings stand out by this much, else they would flicker against the wall. */
const PROUD = 0.06;

type Points = [number, number][];

const outline = (section: number, points: Points): Outline => ({ section, points: Float64Array.from(points.flat()) });

/** Rectangle between two x and two y. */
const box = (section: number, front: number, rear: number, left: number, right: number): Outline =>
  outline(section, [
    [rear, right],
    [front, right],
    [front, left],
    [rear, left],
  ]);

/** Hull of a section with cut corners at the front and at the rear. */
function hull(section: number, front: number, rear: number, width: number, nose: number, tail: number): Outline {
  const half = width / 2;
  const points: Points = [];
  if (tail > 0) points.push([rear, half - tail * 0.8], [rear + tail, half]);
  else points.push([rear, half]);
  if (nose > 0) points.push([front - nose, half], [front, half - nose * 0.6], [front, -half + nose * 0.6], [front - nose, -half]);
  else points.push([front, half], [front, -half]);
  if (tail > 0) points.push([rear + tail, -half], [rear, -half + tail * 0.8]);
  else points.push([rear, -half]);
  return outline(section, points);
}

function disc(section: number, x: number, radius: number, corners: number): Outline {
  const points: Points = [];
  for (let i = 0; i < corners; i++) {
    const angle = (i * 2 * Math.PI) / corners;
    points.push([x + radius * Math.cos(angle), -radius * Math.sin(angle)]);
  }
  return outline(section, points);
}

interface Recipe {
  sections: number[];
  width: number;
  height: number;
  /** Bottom of the skirt, bottom and top of the window band. */
  floor: number;
  sill: number;
  lintel: number;
  /** Cut of the corners at the ends, metres. */
  nose: number;
  /** Axles as [section, x]. */
  axles: [number, number][];
  /** Doors as [section, x of the middle], on the right. */
  doors: [number, number][];
  /** Rail vehicles run both ways: doors on both sides, the same cab at each end. */
  bothWays: boolean;
  /** Roof units as [section, front, rear]. */
  units: [number, number, number][];
  pantograph: [number, number] | null;
}

const RECIPES: Record<'standard' | 'articulated' | 'midi' | 'tram' | 'metro' | 'train', Recipe> = {
  standard: {
    sections: [12],
    width: 2.55,
    height: 3.1,
    floor: 0.3,
    sill: 1.05,
    lintel: 2.4,
    nose: 0.35,
    axles: [[0, -2.7], [0, -8.6]],
    doors: [[0, -1.25], [0, -5.7], [0, -10]],
    bothWays: false,
    units: [[0, -6.6, -9.4]],
    pantograph: null,
  },
  midi: {
    sections: [9.27],
    width: 2.45,
    height: 3,
    floor: 0.3,
    sill: 1.05,
    lintel: 2.35,
    nose: 0.45,
    axles: [[0, -2.2], [0, -6.68]],
    doors: [[0, -1.1], [0, -4.5]],
    bothWays: false,
    units: [[0, -5.6, -7.4]],
    pantograph: null,
  },
  articulated: {
    sections: [10.6, 7.4],
    width: 2.55,
    height: 3.1,
    floor: 0.3,
    sill: 1.05,
    lintel: 2.4,
    nose: 0.35,
    axles: [[0, -2.7], [0, -8.6], [1, -4]],
    doors: [[0, -1.25], [0, -5.7], [1, -2.2], [1, -5.7]],
    bothWays: false,
    units: [[0, -4.2, -6.8], [1, -2.6, -5]],
    pantograph: null,
  },
  metro: {
    sections: [11.44, 11.44],
    width: 2.5,
    height: 3.35,
    floor: 0.35,
    sill: 1.35,
    lintel: 2.6,
    nose: 0.6,
    axles: [[0, -2.2], [0, -4], [0, -10.6], [1, -0.85], [1, -7.4], [1, -9.2]],
    doors: [[0, -1.9], [0, -5.6], [0, -9.1], [1, -2.3], [1, -5.8], [1, -9.5]],
    bothWays: true,
    units: [[1, -3, -8]],
    pantograph: [0, -8.6],
  },
  tram: {
    sections: [7.6, 6.3, 5.6, 6.4, 5.6, 6.3, 7.6],
    width: 2.65,
    height: 3.6,
    floor: 0.2,
    sill: 0.95,
    lintel: 2.65,
    nose: 1.3,
    axles: [],
    doors: [[0, -5.6], [1, -3.15], [3, -1.7], [3, -4.7], [5, -3.15], [6, -2]],
    bothWays: true,
    units: [[1, -1.2, -5], [2, -1.2, -4.4], [4, -1.2, -4.4], [5, -1.2, -5]],
    pantograph: [3, -3.2],
  },
  // Three cars of a regional train, 79.9 m in all. Width, height and doors are plausible, not taken from a data sheet.
  train: {
    sections: [27.2, 25.5, 27.2],
    width: 2.82,
    height: 4.1,
    floor: 0.45,
    sill: 1.65,
    lintel: 2.95,
    nose: 1.4,
    axles: [[0, -3.6], [0, -6], [0, -25.4], [0, -27], [1, -24], [1, -25.4], [2, -1.6], [2, -21.2], [2, -23.6]],
    doors: [[0, -8.6], [0, -18.6], [1, -7.6], [1, -17.9], [2, -8.6], [2, -18.6]],
    bothWays: true,
    units: [[0, -10, -17], [1, -9, -16.5], [2, -10, -17]],
    pantograph: [1, -4],
  },
};

/** Free space between a section end and the joint, covered by the bellows. */
const JOINT_GAP = 0.4;

function buildModel(type: keyof typeof RECIPES, detail: Detail): BodyModel {
  const recipe = RECIPES[type];
  const { sections, width, height, floor, sill, lintel, nose, bothWays } = recipe;
  const last = sections.length - 1;
  const half = width / 2;
  const tail = bothWays ? nose : 0.12;
  const parts: Part[] = [];
  const add = (name: PartName, base: number, top: number, outlines: Outline[]) => {
    if (outlines.length > 0) parts.push({ name, base, top, outlines });
  };
  const each = (make: (section: number, front: number, rear: number) => Outline) =>
    sections.map((length, i) => make(i, i === 0 ? 0 : -JOINT_GAP, i === last ? -length : -length + JOINT_GAP));
  /** Hull of every section, drawn in by `inset`; the ends lean back by `lean`. */
  const shell = (inset: number, lean: number) =>
    each((i, front, rear) =>
      hull(
        i,
        i === 0 ? front - lean : front - inset,
        i === last ? rear + (bothWays ? lean : inset) : rear + inset,
        width - inset * 2,
        i === 0 ? nose : 0,
        i === last ? tail : 0,
      ),
    );

  add('shadow', 0, 0, each((i, front, rear) => hull(i, front + 0.35, rear - 0.35, width + 0.7, i === 0 ? nose : 0, i === last ? tail : 0)));
  if (last > 0) add('joint', floor + 0.2, height - 0.25, sections.slice(1).map((_, i) => disc(i + 1, 0, half - 0.14, 10)));

  const lean = bothWays && nose > 1 ? 0.35 : 0;
  add('skirt', floor, sill - 0.3, shell(0, 0));
  add('panel', sill - 0.3, sill, shell(0, lean * 0.3));
  add('glass', sill, lintel, shell(0.03, lean));
  add('panel', lintel, height - 0.16, shell(0, lean * 1.6));
  add('roof', height - 0.16, height, shell(0.16, lean * 1.6 + 0.16));

  const lampY = half - 0.55;
  add('display', lintel + 0.08, height - 0.24, [
    box(0, PROUD - lean * 1.6, -0.3 - lean * 1.6, -half * 0.68, half * 0.68),
  ]);
  if (detail === 'low') return { type, sections, length: sum(sections), width, height, reference: REFERENCE, ...BENDS[type], parts };

  // A wheel is three slabs, narrower at the bottom and at the top, to read as round.
  const axle = (reach: number) => recipe.axles.map(([i, x]) => box(i, x + reach, x - reach, -half - PROUD, half + PROUD));
  add('wheel', 0, 0.16, axle(0.3));
  add('wheel', 0.16, 0.8, axle(0.48));
  add('wheel', 0.8, 0.96, axle(0.3));
  if (type === 'tram') {
    add('wheel', 0, floor, [0, 2, 4, 6].map((i) => box(i, -sections[i] / 2 + 1.4, -sections[i] / 2 - 1.4, -half + 0.2, half - 0.2)));
  }

  add(
    'door',
    floor + 0.08,
    lintel + 0.04,
    recipe.doors.flatMap(([i, x]) => [
      box(i, x + 0.62, x - 0.62, half - 0.2, half + PROUD),
      ...(bothWays ? [box(i, x + 0.62, x - 0.62, -half - PROUD, -half + 0.2)] : []),
    ]),
  );
  // The pillars cross the whole width: one slab shows on both sides.
  const pillars: Outline[] = [];
  sections.forEach((length, i) => {
    const from = i === 0 ? nose + 1.75 : JOINT_GAP + 0.1;
    const to = length - (i === last ? (bothWays ? nose + 1.2 : 0.16) : JOINT_GAP + 0.1);
    const count = Math.max(1, Math.round((to - from) / 1.9));
    for (let k = 0; k <= count; k++) {
      const x = -(from + ((to - from) * k) / count);
      const atDoor = recipe.doors.some(([section, door]) => section === i && Math.abs(door - x) < 0.7);
      if (!atDoor) pillars.push(box(i, x + 0.07, x - 0.07, -half - 0.02, half + 0.02));
    }
  });
  add('panel', sill, lintel, pillars);

  const rear = -sections[last];
  const pair = (section: number, front: number, back: number, y: number, size: number) => [
    box(section, front, back, y - size, y + size),
    box(section, front, back, -y - size, -y + size),
  ];
  add('headlight', sill - 0.42, sill - 0.2, pair(0, PROUD, -0.2, bothWays ? half - nose * 0.6 - 0.2 : lampY, 0.2));
  add('taillight', sill - 0.25, sill + 0.1, pair(last, rear + 0.2, rear - PROUD, bothWays ? half - nose * 0.6 - 0.2 : half - 0.3, 0.13));
  if (!bothWays) add('panel', sill, sill + 0.5, [box(last, rear + 0.3, rear - 0.04, -half + 0.1, half - 0.1)]);

  add('unit', height, height + 0.28, recipe.units.map(([i, front, back]) => box(i, front, back, -half * 0.62, half * 0.62)));
  if (recipe.pantograph) {
    const [i, x] = recipe.pantograph;
    add('joint', height, height + 0.75, [box(i, x + 0.08, x - 0.08, -0.35, -0.25), box(i, x + 0.08, x - 0.08, 0.25, 0.35)]);
    add('joint', height + 0.75, height + 0.85, [box(i, x + 0.2, x - 0.2, -0.85, 0.85)]);
  }
  return { type, sections, length: sum(sections), width, height, reference: REFERENCE, ...BENDS[type], parts };
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/**
 * Composition not known: one plain grey volume, without doors, axles or roof
 * equipment. Only the windscreen and the display tell the front.
 */
function buildUnknown(): BodyModel {
  const length = 12;
  const width = 2.55;
  const shell = (inset: number) => [hull(0, -inset, -length + inset, width - inset * 2, 0.6, 0.6)];
  return {
    type: 'unknown',
    sections: [length],
    length,
    width,
    height: 3,
    reference: REFERENCE,
    ...BENDS.unknown,
    parts: [
      { name: 'shadow', base: 0, top: 0, outlines: [hull(0, 0.35, -length - 0.35, width + 0.7, 0.6, 0.6)] },
      { name: 'plain', base: 0.3, top: 1.15, outlines: shell(0) },
      { name: 'glass', base: 1.15, top: 2.3, outlines: shell(0.05) },
      { name: 'plain', base: 2.3, top: 2.84, outlines: shell(0) },
      { name: 'plainRoof', base: 2.84, top: 3, outlines: shell(0.16) },
      { name: 'display', base: 2.4, top: 2.74, outlines: [box(0, PROUD, -0.3, -0.75, 0.75)] },
    ],
  };
}

/** Heading not known: a round marker, because a bus shape would point somewhere. */
function buildMarker(): BodyModel {
  return {
    type: 'marker',
    sections: [4],
    length: 4,
    width: 4,
    height: 3,
    reference: 2,
    ...BENDS.marker,
    parts: [
      { name: 'shadow', base: 0, top: 0, outlines: [disc(0, -2, 2.3, 16)] },
      { name: 'plain', base: 0.3, top: 1.15, outlines: [disc(0, -2, 2, 16)] },
      { name: 'glass', base: 1.15, top: 2.3, outlines: [disc(0, -2, 1.94, 16)] },
      { name: 'plain', base: 2.3, top: 2.84, outlines: [disc(0, -2, 2, 16)] },
      { name: 'plainRoof', base: 2.84, top: 3, outlines: [disc(0, -2, 1.8, 16)] },
    ],
  };
}

const models = new Map<string, BodyModel>();

/** Shared and never changed after its creation. */
export function bodyModel(type: BodyType, detail: Detail): BodyModel {
  const key = `${type}/${detail}`;
  let model = models.get(key);
  if (!model) {
    model = type === 'unknown' ? buildUnknown() : type === 'marker' ? buildMarker() : buildModel(type, detail);
    models.set(key, model);
  }
  return model;
}

/** Bar across the roof of a late vehicle: the same sign as the bar of the late wedge in 2D. */
export function lateBar(model: BodyModel): Part {
  const x = -model.sections[0] / 2;
  const half = model.width / 2;
  return {
    name: 'late',
    base: model.height,
    top: model.height + 0.36,
    outlines: [box(0, x + 0.45, x - 0.45, -half, half)],
  };
}

export const bodyTypeOf = (kind: VehicleKind, body: BusBody, hasDirection: boolean): BodyType =>
  !hasDirection ? 'marker' : kind === 'bus' ? body : kind;
