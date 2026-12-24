/**
 * Cuts the vehicle pictures out of assets/brand/vehicles-source.webp: `npm run vehicles`.
 * The source has no transparency: a grey checkerboard and a soft shadow are painted behind the
 * vehicles. Each vehicle has a navy outline, so everything grey that can be reached from the
 * outside, or that fills one of the listed openings, is background.
 */
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';

const root = new URL('../', import.meta.url).pathname;
const SOURCE = `${root}assets/brand/vehicles-source.webp`;
const FOLDER = `${root}assets/vehicles`;
const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 };

/** Part of the source that holds one vehicle, and points inside closed openings. */
const VEHICLES = {
  bus: { area: { left: 50, top: 70, width: 590, height: 460 }, openings: [] },
  tram: { area: { left: 700, top: 60, width: 570, height: 460 }, openings: [[1003, 122]] },
  metro: { area: { left: 45, top: 640, width: 545, height: 470 }, openings: [] },
  train: { area: { left: 670, top: 660, width: 600, height: 470 }, openings: [] },
} as const;

/** Canvas of a finished picture on the map, in points. */
const WIDTH = 48;
const HEIGHT = 40;
/** The pictures of the pages are shown a little larger. */
const PAGE_SCALE = 1.25;
/** Pale rim that keeps the navy outline visible on a dark map or page, in points. */
const RIM = 1.25;
const WORK = 8;

const INK = [4, 14, 38];
/** Above this brightness a grey pixel is background; the outline is far below. */
const EDGE = 48;

type Vehicle = (typeof VEHICLES)[keyof typeof VEHICLES];

async function cutOut({ area, openings }: Vehicle) {
  const { width, height } = area;
  const rgb = await sharp(SOURCE).removeAlpha().extract(area).raw().toBuffer();
  const light = (at: number) => (rgb[at * 3] + rgb[at * 3 + 1] + rgb[at * 3 + 2]) / 3;
  const isGrey = (at: number) => {
    const channels = [rgb[at * 3], rgb[at * 3 + 1], rgb[at * 3 + 2]];
    return Math.max(...channels) - Math.min(...channels) < 26;
  };
  const outside = new Uint8Array(width * height);
  const queue: number[] = [];
  const visit = (at: number) => {
    if (outside[at] || light(at) < EDGE || !isGrey(at)) return;
    outside[at] = 1;
    queue.push(at);
  };
  for (let x = 0; x < width; x++) [x, (height - 1) * width + x].forEach(visit);
  for (let y = 0; y < height; y++) [y * width, y * width + width - 1].forEach(visit);
  for (const [x, y] of openings) visit((y - area.top) * width + x - area.left);
  while (queue.length > 0) {
    const at = queue.pop()!;
    const x = at % width;
    if (x > 0) visit(at - 1);
    if (x < width - 1) visit(at + 1);
    if (at >= width) visit(at - width);
    if (at < width * (height - 1)) visit(at + width);
  }

  // The shadow leaves teeth along the lower edge: a blurred mask, cut at its middle, is smooth.
  const mask = Buffer.from(outside.map((value) => (value ? 0 : 255)));
  const soft = await sharp(mask, { raw: { width, height, channels: 1 } }).blur(3.2).extractChannel(0).raw().toBuffer();
  const rgba = Buffer.alloc(width * height * 4);
  for (let at = 0; at < width * height; at++) {
    const alpha = Math.max(0, Math.min(255, Math.round((soft[at] - 128) * 4 + 128)));
    if (alpha === 0) continue;
    // The rim of the outline is mixed with the background: only its own colour is kept.
    const color = soft[at] < 215 ? INK : [rgb[at * 3], rgb[at * 3 + 1], rgb[at * 3 + 2]];
    rgba.set([...color, alpha], at * 4);
  }
  const whole = await sharp(rgba, { raw: { width, height, channels: 4 } }).png().toBuffer();
  return sharp(await keepLargest(whole, width, height)).trim({ background: CLEAR, threshold: 1 }).png().toBuffer();
}

/** Removes crumbs of shadow that touch nothing. */
async function keepLargest(picture: Buffer, width: number, height: number) {
  const data = await sharp(picture).raw().toBuffer();
  const group = new Int32Array(width * height);
  const sizes = [0];
  for (let start = 0; start < group.length; start++) {
    if (group[start] || !data[start * 4 + 3]) continue;
    const id = sizes.push(0) - 1;
    const queue = [start];
    group[start] = id;
    while (queue.length > 0) {
      const at = queue.pop()!;
      sizes[id]++;
      const x = at % width;
      for (const next of [x > 0 ? at - 1 : -1, x < width - 1 ? at + 1 : -1, at - width, at + width]) {
        if (next < 0 || next >= group.length || group[next] || !data[next * 4 + 3]) continue;
        group[next] = id;
        queue.push(next);
      }
    }
  }
  const largest = sizes.indexOf(Math.max(...sizes));
  for (let at = 0; at < group.length; at++) if (group[at] !== largest) data[at * 4 + 3] = 0;
  return sharp(data, { raw: { width, height, channels: 4 } }).png().toBuffer();
}

/** Centres the vehicle on the canvas and puts the pale rim behind it. */
async function finish(picture: Buffer) {
  const width = WIDTH * WORK;
  const height = HEIGHT * WORK;
  const border = Math.ceil((RIM + 0.5) * WORK);
  const inner = await sharp(picture)
    .resize(width - border * 2, height - border * 2, { fit: 'contain', background: CLEAR })
    .extend({ top: border, bottom: border, left: border, right: border, background: CLEAR })
    .png()
    .toBuffer();
  const alpha = await sharp(inner).extractChannel('alpha').raw().toBuffer();
  const reach = RIM * WORK;
  const steps = Array.from({ length: 48 }, (_, i) => (i * Math.PI) / 24).map((angle) => [Math.round(Math.cos(angle) * reach), Math.round(Math.sin(angle) * reach)]);
  const rim = Buffer.alloc(width * height * 4, 255);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let most = alpha[y * width + x];
      for (const [dx, dy] of steps) {
        const px = x + dx;
        const py = y + dy;
        if (px >= 0 && py >= 0 && px < width && py < height) most = Math.max(most, alpha[py * width + px]);
      }
      rim[(y * width + x) * 4 + 3] = most;
    }
  }
  return sharp(rim, { raw: { width, height, channels: 4 } }).composite([{ input: inner }]).png().toBuffer();
}

const write = (picture: Buffer, scale: number, file: string) =>
  sharp(picture)
    .resize(Math.round(WIDTH * scale), Math.round(HEIGHT * scale))
    .png({ palette: true, quality: 90, compressionLevel: 9, effort: 10 })
    .toFile(`${FOLDER}/${file}.png`);

mkdirSync(`${FOLDER}/web`, { recursive: true });
for (const [name, vehicle] of Object.entries(VEHICLES)) {
  const picture = await finish(await cutOut(vehicle));
  for (const scale of [1, 2, 3]) await write(picture, PAGE_SCALE * scale, `${name}${scale === 1 ? '' : `@${scale}x`}`);
  // One size for the map, like the other map images.
  await write(picture, 2, `map-${name}@2x`);
  // The web export of Expo ignores the @2x and @3x files: it gets one sharp file under a plain name.
  await write(picture, PAGE_SCALE * 3, `web/${name}`);
  await write(picture, 2, `web/map-${name}`);
  if (process.env.PREVIEW_DIR) await sharp(picture).toFile(`${process.env.PREVIEW_DIR}/${name}.png`);
}
console.log(`${Object.keys(VEHICLES).length} vehicles written`);
