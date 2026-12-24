/**
 * Derives every icon and illustration from assets/brand/mascot-source.webp.
 * The character is only cropped, scaled and placed on a background, never redrawn.
 */
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';

const root = new URL('../', import.meta.url).pathname;
const SOURCE = `${root}assets/brand/mascot-source.webp`;
/** The pale blue of the wings: navy cap, yellow face and dark antennae all stand out on it. */
const SKY = '#D3E5F6';
const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 };

/** Whole character, trimmed to its visible pixels. */
const FULL = { left: 102, top: 34, width: 1063, height: 1174 };
/** Head, cap and antennae. */
const HEAD = { left: 148, top: 14, width: 900, height: 900 };

const crop = (area: typeof FULL) => sharp(SOURCE).extract(area).png().toBuffer();
const full = await crop(FULL);
const head = await crop(HEAD);

/** Places the picture, `ratio` of the canvas wide or high, in the middle of a square canvas. */
async function place(picture: Buffer, size: number, ratio: number, background: string | typeof CLEAR) {
  const inner = Math.round(size * ratio);
  const scaled = await sharp(picture).resize(inner, inner, { fit: 'contain', background: CLEAR }).png().toBuffer();
  return sharp({ create: { width: size, height: size, channels: 4, background } }).composite([{ input: scaled }]);
}
const flat = async (size: number, file: string) =>
  sharp(await (await place(head, 1024, 1, SKY)).png().toBuffer())
    .resize(size, size)
    .flatten({ background: SKY })
    .png({ compressionLevel: 9, palette: size < 1024 })
    .toFile(file);

/** White picture whose opacity comes from the character: dark parts solid, light parts faint. */
async function monochrome(picture: Buffer) {
  const { data, info } = await sharp(picture).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let at = 0; at < data.length; at += 4) {
    const light = (0.3 * data[at] + 0.59 * data[at + 1] + 0.11 * data[at + 2]) / 255;
    const faint = Math.min(1, Math.max(0, (light - 0.35) / 0.2));
    data[at + 3] = Math.round(data[at + 3] * (1 - 0.72 * faint));
    data.fill(255, at, at + 3);
  }
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
}

await flat(1024, `${root}assets/icon.png`);
mkdirSync(`${root}public`, { recursive: true });
await flat(180, `${root}public/apple-touch-icon.png`);
await flat(192, `${root}public/icon-192.png`);
await flat(512, `${root}public/icon-512.png`);
await flat(96, `${root}assets/favicon.png`);

/** Head centred and inside the 66 dp circle; the body runs on, so that no mask shows a cut edge. */
async function adaptive(picture: Buffer, file: string) {
  const scale = (1024 * 0.56) / HEAD.width;
  const scaled = await sharp(picture).resize({ width: Math.round(FULL.width * scale) }).png().toBuffer();
  const left = Math.round(512 - (HEAD.left + HEAD.width / 2 - FULL.left) * scale);
  const top = Math.round(512 - (HEAD.top + HEAD.height / 2 - FULL.top) * scale);
  await sharp({ create: { width: 1024, height: 1024, channels: 4, background: CLEAR } })
    .composite([{ input: scaled, left, top }])
    .png({ palette: true })
    .toFile(file);
}
await adaptive(full, `${root}assets/icon-foreground.png`);
await adaptive(await monochrome(full), `${root}assets/icon-monochrome.png`);
await sharp({ create: { width: 1024, height: 1024, channels: 3, background: SKY } }).png({ palette: true }).toFile(`${root}assets/icon-background.png`);
const mono = await monochrome(head);
await (await place(mono, 96, 1, CLEAR)).png().toFile(`${root}assets/notification.png`);

await (await place(full, 800, 0.94, CLEAR)).png({ palette: true }).toFile(`${root}assets/splash.png`);
// The dark arm and antennae would vanish on a dark screen: a pale disc carries them.
const disc = Buffer.from(`<svg width="800" height="800"><circle cx="400" cy="400" r="400" fill="${SKY}"/></svg>`);
const inDisc = await (await place(full, 800, 0.74, CLEAR)).png().toBuffer();
await sharp(disc).composite([{ input: inDisc }]).png({ palette: true }).toFile(`${root}assets/splash-dark.png`);

// Shown at 112 points at most.
for (const scale of [1, 2, 3]) {
  await sharp(full)
    .resize({ height: 112 * scale })
    .webp({ quality: 82, alphaQuality: 90, effort: 6 })
    .toFile(`${root}assets/brand/mascot${scale === 1 ? '' : `@${scale}x`}.webp`);
}
