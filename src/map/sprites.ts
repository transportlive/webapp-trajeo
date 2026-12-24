/**
 * Map icons drawn as signed distance fields, so that one image takes any
 * colour. The web build draws them at start-up; native builds load the PNG
 * files written by `npm run sprites` from the same code.
 */

export const SPRITE_RATIO = 2;
/** Distance encoded on each side of the edge, in image pixels. */
const SPREAD = 8;
const NOSE = 7;
const MARGIN = NOSE + 4;
const BARE_MARGIN = 4;
const SIGN_HEIGHT = 24;
export const MIN_SIGN_CHARS = 2;
export const MAX_SIGN_CHARS = 9;

export interface Sprite {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

type Distance = (x: number, y: number) => number;

export const signWidth = (chars: number) => 10 + 8 * chars;

const roundedRect =
  (halfWidth: number, halfHeight: number, corner: number): Distance =>
  (x, y) => {
    const dx = Math.abs(x) - halfWidth + corner;
    const dy = Math.abs(y) - halfHeight + corner;
    return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - corner;
  };

/** Signed distance to a polygon, negative inside. */
function polygon(points: [number, number][]): Distance {
  return (x, y) => {
    let distance = Infinity;
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [xi, yi] = points[i];
      const [xj, yj] = points[j];
      const ex = xj - xi;
      const ey = yj - yi;
      const t = Math.max(0, Math.min(1, ((x - xi) * ex + (y - yi) * ey) / (ex * ex + ey * ey)));
      distance = Math.min(distance, Math.hypot(x - xi - ex * t, y - yi - ey * t));
      if (yi > y !== yj > y && x < (ex * (y - yi)) / ey + xi) inside = !inside;
    }
    return inside ? -distance : distance;
  };
}

function draw(width: number, height: number, distance: Distance): Sprite {
  const w = Math.round(width * SPRITE_RATIO);
  const h = Math.round(height * SPRITE_RATIO);
  const data = new Uint8ClampedArray(w * h * 4);
  for (let row = 0; row < h; row++) {
    for (let column = 0; column < w; column++) {
      const x = (column + 0.5) / SPRITE_RATIO - width / 2;
      const y = (row + 0.5) / SPRITE_RATIO - height / 2;
      data[(row * w + column) * 4 + 3] = Math.round(255 * (0.75 - (distance(x, y) * SPRITE_RATIO) / SPREAD));
    }
  }
  return { width: w, height: h, data };
}

/** `direction` is 0 to 7 (clockwise from north, 45 degrees each) or null. */
function drawSign(chars: number, direction: number | null): Sprite {
  const halfWidth = signWidth(chars) / 2;
  const halfHeight = SIGN_HEIGHT / 2;
  const body = roundedRect(halfWidth, halfHeight, 3);
  let shape = body;
  if (direction !== null) {
    const angle = (direction * Math.PI) / 4;
    const dx = Math.sin(angle);
    const dy = -Math.cos(angle);
    const diagonal = direction % 2 === 1;
    const edgeX = diagonal ? Math.sign(dx) * (halfWidth - 2) : dx * halfWidth;
    const edgeY = diagonal ? Math.sign(dy) * (halfHeight - 2) : dy * halfHeight;
    const nose = polygon([
      [edgeX + dx * NOSE, edgeY + dy * NOSE],
      [edgeX - dy * 6.5 - dx * 2, edgeY + dx * 6.5 - dy * 2],
      [edgeX + dy * 6.5 - dx * 2, edgeY - dx * 6.5 - dy * 2],
    ]);
    shape = (x, y) => Math.min(body(x, y), nose(x, y));
  }
  // The whole image counts in collisions: without a nose it is cut closer, and more signs fit.
  const margin = direction === null ? BARE_MARGIN : MARGIN;
  return draw(signWidth(chars) + margin * 2, SIGN_HEIGHT + margin * 2, shape);
}

export const signSpriteName = (chars: number, direction: number | null) =>
  `sign-${Math.min(MAX_SIGN_CHARS, Math.max(MIN_SIGN_CHARS, chars))}-${direction ?? 'x'}`;

export const directionOf = (heading: number) => Math.round((((heading % 360) + 360) % 360) / 45) % 8;

/** Only the edge of a shape, 2 points thick: an estimated position is hollow. */
const hollow =
  (shape: Distance): Distance =>
  (x, y) =>
    Math.abs(shape(x, y) + 1) - 1;

const RING_DASHES = 12;
/** Dashed circle around the picture of an estimated vehicle. */
const dashedRing =
  (circle: number): Distance =>
  (x, y) => {
    const step = (2 * Math.PI) / RING_DASHES;
    const angle = Math.atan2(y, x);
    const off = angle - Math.round(angle / step) * step;
    return roundedRect(1.1, 3.4, 1)(Math.hypot(x, y) * Math.cos(off) - circle, Math.hypot(x, y) * Math.sin(off));
  };

/** Every sprite, by name. */
export function drawSprites(): Record<string, Sprite> {
  const diamond = polygon([[0, -6.5], [6.5, 0], [0, 6.5], [-6.5, 0]]);
  const wedge = polygon([[0, -7], [6, 6], [0, 3], [-6, 6]]);
  const lateWedge = polygon([[0, -9], [6, 3], [0, 1], [-6, 3]]);
  const lateBar: Distance = (x, y) => roundedRect(6.5, 1.6, 0.5)(x, y - 8);
  const dot: Distance = (x, y) => Math.hypot(x, y) - 4.5;
  const sprites: Record<string, Sprite> = {
    diamond: draw(20, 20, diamond),
    'diamond-open': draw(20, 20, hollow(diamond)),
    wedge: draw(24, 24, wedge),
    'wedge-open': draw(24, 24, hollow(wedge)),
    'wedge-late': draw(24, 28, (x, y) => Math.min(lateWedge(x, y), lateBar(x, y))),
    'wedge-late-open': draw(24, 28, (x, y) => Math.min(hollow(lateWedge)(x, y), lateBar(x, y))),
    dot: draw(18, 18, dot),
    'dot-open': draw(18, 18, hollow(dot)),
    'ring-dashed': draw(58, 58, dashedRing(25)),
    cross: draw(20, 20, (x, y) => {
      const u = (x + y) * Math.SQRT1_2;
      const v = (x - y) * Math.SQRT1_2;
      return Math.min(roundedRect(6.5, 1.5, 0.5)(u, v), roundedRect(1.5, 6.5, 0.5)(u, v));
    }),
  };
  for (let chars = MIN_SIGN_CHARS; chars <= MAX_SIGN_CHARS; chars++) {
    for (let direction = 0; direction < 8; direction++) {
      sprites[signSpriteName(chars, direction)] = drawSign(chars, direction);
    }
    sprites[signSpriteName(chars, null)] = drawSign(chars, null);
  }
  return sprites;
}
