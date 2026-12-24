import type { BodyModel, Part } from './body';

/** Same structure as `ShapePath` of `@/lib/geo`. */
export interface RoutePath {
  points: [number, number][];
  cumulative: Float64Array;
}

const RAD = Math.PI / 180;
/** Metres per degree of latitude, for the earth radius used in `@/lib/geo`. */
const METERS_PER_DEGREE = RAD * 6_371_000;
/** About one centimetre: shorter text to serialise for the native map. */
const PRECISION = 1e7;
export const MAX_SECTIONS = 7;

/** Where each section stands. Reused at every step. */
export interface Pose {
  /** Front end of each section, metres east and north of the origin. */
  x: Float64Array;
  y: Float64Array;
  /** Forward unit vector of each section. */
  dx: Float64Array;
  dy: Float64Array;
  originLon: number;
  originLat: number;
  lonPerMeter: number;
  latPerMeter: number;
}

export const createPose = (): Pose => ({
  x: new Float64Array(MAX_SECTIONS),
  y: new Float64Array(MAX_SECTIONS),
  dx: new Float64Array(MAX_SECTIONS),
  dy: new Float64Array(MAX_SECTIONS),
  originLon: 0,
  originLat: 0,
  lonPerMeter: 0,
  latPerMeter: 0,
});

/** Shorter steps of a shape say nothing about the direction of the road. */
const MIN_STEP = 2;
/** From this angle on a vertex is a way back, which could be read as a left or a right turn. */
const U_TURN = 150;
/** Two ways back closer than this are the two ends of the same spur. */
const SPUR_METERS = 60;

/**
 * Running sums along a path. The mean position or the mean heading of any stretch is then one
 * subtraction, however many vertices it holds.
 */
interface Profile {
  /** Integrals of the longitude and latitude, relative to the first point, at each vertex. */
  lon: Float64Array;
  lat: Float64Array;
  /** Start of each stretch of constant heading, its heading, and the first and second integrals there. */
  at: number[];
  /** Radians clockwise from north, not wrapped: a turn is the difference of two neighbours. */
  heading: number[];
  turned: number[];
  turnedTwice: number[];
}

const profiles = new WeakMap<RoutePath, Profile>();

function profileOf(path: RoutePath): Profile {
  let profile = profiles.get(path);
  if (!profile) {
    profile = buildProfile(path);
    profiles.set(path, profile);
  }
  return profile;
}

function buildProfile({ points, cumulative }: RoutePath): Profile {
  const count = points.length;
  const profile: Profile = { lon: new Float64Array(count), lat: new Float64Array(count), at: [], heading: [], turned: [], turnedTwice: [] };
  const [lon0, lat0] = points[0];
  for (let i = 1; i < count; i++) {
    const half = (cumulative[i] - cumulative[i - 1]) / 2;
    profile.lon[i] = profile.lon[i - 1] + (points[i - 1][0] + points[i][0] - 2 * lon0) * half;
    profile.lat[i] = profile.lat[i - 1] + (points[i - 1][1] + points[i][1] - 2 * lat0) * half;
  }

  const { at, heading, turned, turnedTwice } = profile;
  const lonMeters = METERS_PER_DEGREE * Math.cos(lat0 * RAD);
  let from = 0;
  let lastBack = -Infinity;
  let lastSign = 0;
  for (let i = 1; i < count; i++) {
    const east = (points[i][0] - points[from][0]) * lonMeters;
    const north = (points[i][1] - points[from][1]) * METERS_PER_DEGREE;
    if (Math.sqrt(east * east + north * north) < MIN_STEP) continue;
    const start = cumulative[from];
    const direction = Math.atan2(east, north);
    const last = heading.length - 1;
    if (last < 0) {
      at.push(start);
      heading.push(direction);
      turned.push(0);
      turnedTwice.push(0);
    } else {
      let turn = Math.atan2(Math.sin(direction - heading[last]), Math.cos(direction - heading[last]));
      if (Math.abs(turn) > U_TURN * RAD) {
        // The second end of a spur undoes the first one, else the vehicle would spin right round.
        if (start - lastBack < SPUR_METERS && Math.sign(turn) === lastSign) turn -= 2 * Math.PI * lastSign;
        lastSign = Math.sign(turn);
        lastBack = start;
      }
      const step = start - at[last];
      turned.push(turned[last] + heading[last] * step);
      turnedTwice.push(turnedTwice[last] + turned[last] * step + (heading[last] * step * step) / 2);
      at.push(start);
      heading.push(heading[last] + turn);
    }
    from = i;
  }
  if (at.length === 0) {
    at.push(0);
    heading.push(0);
    turned.push(0);
    turnedTwice.push(0);
  }
  return profile;
}

/** Index of the last value at or under `target`, or 0. */
function indexAt(values: ArrayLike<number>, target: number): number {
  let low = 0;
  let high = values.length;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (values[middle] <= target) low = middle;
    else high = middle;
  }
  return low;
}

const integral = new Float64Array(2);

/** Integral of the position up to `along`. Both ends are extended in a straight line. */
function integratePosition({ points, cumulative }: RoutePath, { lon, lat }: Profile, along: number): void {
  const i = Math.max(0, Math.min(points.length - 2, indexAt(cumulative, along)));
  const a = points[i];
  const b = points[i + 1] ?? a;
  const step = along - cumulative[i];
  const span = (points.length > 1 ? cumulative[i + 1] : 0) - cumulative[i];
  const bend = span > 0 ? (step * step) / (2 * span) : 0;
  integral[0] = lon[i] + (a[0] - points[0][0]) * step + (b[0] - a[0]) * bend;
  integral[1] = lat[i] + (a[1] - points[0][1]) * step + (b[1] - a[1]) * bend;
}

function integrateHeadingTwice({ at, heading, turned, turnedTwice }: Profile, along: number): number {
  const i = indexAt(at, along);
  const step = along - at[i];
  return turnedTwice[i] + turned[i] * step + (heading[i] * step * step) / 2;
}

/** Mean heading between two places of the path with its corners rounded over `easing` metres. */
const meanHeading = (profile: Profile, from: number, to: number, easing: number): number =>
  (integrateHeadingTwice(profile, to + easing) -
    integrateHeadingTwice(profile, to - easing) -
    integrateHeadingTwice(profile, from + easing) +
    integrateHeadingTwice(profile, from - easing)) /
  (2 * easing * (to - from));

/** Lon and lat on the path with its corners rounded: the mean over `easing` metres on both sides. */
export function locateOnPath(path: RoutePath, along: number, easing: number, out: Float64Array): void {
  const profile = profileOf(path);
  integratePosition(path, profile, along - easing);
  const lon = integral[0];
  const lat = integral[1];
  integratePosition(path, profile, along + easing);
  out[0] = path.points[0][0] + (integral[0] - lon) / (2 * easing);
  out[1] = path.points[0][1] + (integral[1] - lat) / (2 * easing);
}

const located = new Float64Array(2);
/** Road covered by a section, over its length: 1.42 across a right angle. */
const MAX_COVER = 1.5;
const FITTING_STEPS = 3;

function setOrigin(pose: Pose, lon: number, lat: number) {
  pose.originLon = lon;
  pose.originLat = lat;
  pose.latPerMeter = 1 / METERS_PER_DEGREE;
  pose.lonPerMeter = pose.latPerMeter / Math.cos(lat * RAD);
}

/** Straight vehicle: the route shape is not known. Heading in degrees, clockwise from north. */
export function poseStraight(pose: Pose, model: BodyModel, lon: number, lat: number, heading: number, scale: number): void {
  setOrigin(pose, lon, lat);
  const dx = Math.sin(heading * RAD);
  const dy = Math.cos(heading * RAD);
  let ahead = model.reference * scale;
  for (let i = 0; i < model.sections.length; i++) {
    pose.x[i] = dx * ahead;
    pose.y[i] = dy * ahead;
    pose.dx[i] = dx;
    pose.dy[i] = dy;
    ahead -= model.sections[i] * scale;
  }
}

/**
 * Vehicle on its route: the front end follows the path with its corners rounded, and each section
 * takes the mean heading of the stretch it covers on that rounded path. Headings are continuous, so nothing jumps at a vertex, and no joint opens further than the real one.
 * Sections keep their length and stay joined.
 */
export function poseOnPath(pose: Pose, model: BodyModel, path: RoutePath, along: number, scale: number): void {
  const profile = profileOf(path);
  const easing = model.easing * scale;
  const limit = model.maxBend * RAD;
  locateOnPath(path, along, easing, located);
  setOrigin(pose, located[0], located[1]);
  let at = along + model.reference * scale;
  locateOnPath(path, at, easing, located);
  let x = (located[0] - pose.originLon) / pose.lonPerMeter;
  let y = (located[1] - pose.originLat) / pose.latPerMeter;
  // Where the front end of the section belongs on the path; `x` and `y` say where the joint is.
  let frontX = x;
  let frontY = y;
  let heading = 0;
  for (let i = 0; i < model.sections.length; i++) {
    const length = model.sections[i] * scale;
    // A chord is shorter than the bent stretch under it: a rigid section covers more road in a
    // corner, else its rear end would swing out of the street. Bounded, because on a way back no
    // stretch is long enough.
    let covered = length;
    for (let k = 0; k < FITTING_STEPS; k++) {
      locateOnPath(path, at - covered, easing, located);
      const toX = frontX - (located[0] - pose.originLon) / pose.lonPerMeter;
      const toY = frontY - (located[1] - pose.originLat) / pose.latPerMeter;
      covered = Math.min(length * MAX_COVER, covered + Math.max(0, length - Math.sqrt(toX * toX + toY * toY)));
    }
    const wanted = meanHeading(profile, at - covered, at, easing);
    heading = i === 0 ? wanted : Math.max(heading - limit, Math.min(heading + limit, wanted));
    const dx = Math.sin(heading);
    const dy = Math.cos(heading);
    pose.x[i] = x;
    pose.y[i] = y;
    pose.dx[i] = dx;
    pose.dy[i] = dy;
    x -= dx * length;
    y -= dy * length;
    at -= covered;
    locateOnPath(path, at, easing, located);
    frontX = (located[0] - pose.originLon) / pose.lonPerMeter;
    frontY = (located[1] - pose.originLat) / pose.latPerMeter;
  }
}

export const poseHeading = (pose: Pose): number => (Math.atan2(pose.dx[0], pose.dy[0]) / RAD + 360) % 360;

const round = (value: number) => Math.round(value * PRECISION) / PRECISION;

/** Coordinates of a MultiPolygon with the size of a part, to be filled by `writePart`. */
export const allocatePart = (part: Part): number[][][][] =>
  part.outlines.map(({ points }) => [Array.from({ length: points.length / 2 + 1 }, () => [0, 0])]);

/** Writes a part in place. Allocates nothing. */
export function writePart(target: number[][][][], part: Part, pose: Pose, scale: number): void {
  const { originLon, originLat, lonPerMeter, latPerMeter } = pose;
  for (let i = 0; i < part.outlines.length; i++) {
    const { section, points } = part.outlines[i];
    const ring = target[i][0];
    const x = pose.x[section];
    const y = pose.y[section];
    const dx = pose.dx[section] * scale;
    const dy = pose.dy[section] * scale;
    const corners = points.length >> 1;
    for (let k = 0; k < corners; k++) {
      const forward = points[k * 2];
      const right = points[k * 2 + 1];
      const position = ring[k];
      position[0] = round(originLon + (x + dx * forward + dy * right) * lonPerMeter);
      position[1] = round(originLat + (y + dy * forward - dx * right) * latPerMeter);
    }
    ring[corners][0] = ring[0][0];
    ring[corners][1] = ring[0][1];
  }
}
