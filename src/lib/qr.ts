/**
 * QR code of a short address: bytes, level M (15 % can be hidden), versions 1 to 6. In these versions all the
 * blocks have the same length, there is one alignment pattern, and no version number is written.
 * After ISO/IEC 18004.
 */

/** Blocks, then bytes of data and of correction in each. */
const VERSIONS = [
  [1, 16, 10],
  [1, 28, 16],
  [1, 44, 26],
  [2, 32, 18],
  [2, 43, 24],
  [4, 27, 16],
] as const;

/** Product in GF(256), modulo x^8 + x^4 + x^3 + x^2 + 1. */
function times(a: number, b: number): number {
  let product = 0;
  for (let bit = 7; bit >= 0; bit--) product = ((product << 1) ^ ((product >> 7) * 0x11d) ^ (((b >> bit) & 1) * a)) & 0xff;
  return product;
}

/** Reed-Solomon: the rest of the division by (x - 1)(x - 2)(x - 4)… */
export function correctionOf(data: readonly number[], length: number): number[] {
  const divisor = [...Array<number>(length - 1).fill(0), 1];
  for (let step = 0, root = 1; step < length; step++, root = times(root, 2)) {
    for (let i = 0; i < length; i++) divisor[i] = times(divisor[i], root) ^ (divisor[i + 1] ?? 0);
  }
  const rest = Array<number>(length).fill(0);
  for (const byte of data) {
    const factor = byte ^ rest.shift()!;
    rest.push(0);
    divisor.forEach((value, i) => (rest[i] ^= times(value, factor)));
  }
  return rest;
}

function codewords(bytes: number[], [blocks, data, correction]: (typeof VERSIONS)[number]): number[] {
  const room = blocks * data;
  // Mode "bytes" on 4 bits, length on 8, the bytes, 4 bits of end: always whole bytes.
  const nibbles = [4, bytes.length >> 4, bytes.length & 15, ...bytes.flatMap((byte) => [byte >> 4, byte & 15]), 0];
  const all = Array.from({ length: nibbles.length / 2 }, (_, i) => (nibbles[2 * i] << 4) | nibbles[2 * i + 1]);
  for (let pad = 0xec; all.length < room; pad ^= 0xec ^ 0x11) all.push(pad);
  const parts = Array.from({ length: blocks }, (_, i) => all.slice(i * data, (i + 1) * data));
  const ends = parts.map((part) => correctionOf(part, correction));
  const woven = (lists: number[][]) => lists[0].flatMap((_, i) => lists.map((list) => list[i]));
  return [...woven(parts), ...woven(ends)];
}

const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

/** Level M and the mask, with their own correction. */
export function formatBits(mask: number): number {
  let rest = mask;
  for (let i = 0; i < 10; i++) rest = (rest << 1) ^ ((rest >> 9) * 0x537);
  return ((mask << 10) | rest) ^ 0x5412;
}

type Grid = (boolean | null)[][];

/** What is the same whatever the text. `null`: free for the data. */
function frame(size: number): Grid {
  const grid: Grid = Array.from({ length: size }, () => Array<boolean | null>(size).fill(null));
  const square = (cx: number, cy: number, reach: number, isDark: (ring: number) => boolean) => {
    for (let y = Math.max(0, cy - reach); y <= Math.min(size - 1, cy + reach); y++) {
      for (let x = Math.max(0, cx - reach); x <= Math.min(size - 1, cx + reach); x++) grid[y][x] = isDark(Math.max(Math.abs(x - cx), Math.abs(y - cy)));
    }
  };
  for (let i = 0; i < size; i++) grid[6][i] = grid[i][6] = i % 2 === 0;
  for (const [x, y] of [[3, 3], [size - 4, 3], [3, size - 4]]) square(x, y, 4, (ring) => ring !== 2 && ring !== 4);
  if (size > 21) square(size - 7, size - 7, 2, (ring) => ring !== 1);
  writeFormat(grid, 0);
  return grid;
}

function writeFormat(grid: Grid, mask: number) {
  const bits = formatBits(mask);
  const size = grid.length;
  const bit = (i: number) => ((bits >> i) & 1) === 1;
  for (let i = 0; i < 15; i++) {
    // Down then left around the first corner, over the dotted lines.
    const [x, y] = i < 6 ? [8, i] : i < 8 ? [8, i + 1] : i === 8 ? [7, 8] : [14 - i, 8];
    grid[y][x] = bit(i);
    if (i < 8) grid[8][size - 1 - i] = bit(i);
    else grid[size - 15 + i][8] = bit(i);
  }
  grid[size - 8][8] = true;
}

/** The bits go up and down by columns of two, from the right. */
function fill(empty: Grid, bytes: number[], mask: number): boolean[][] {
  const size = empty.length;
  const grid = empty.map((row) => [...row]);
  let next = 0;
  for (let right = size - 1; right > 0; right -= 2) {
    if (right === 6) right--;
    const up = ((right + 1) & 2) === 0;
    for (let step = 0; step < size; step++) {
      const y = up ? size - 1 - step : step;
      for (const x of [right, right - 1]) {
        if (empty[y][x] !== null) continue;
        const bit = ((bytes[next >> 3] ?? 0) >> (7 - (next & 7))) & 1;
        next++;
        grid[y][x] = (bit === 1) !== MASKS[mask](x, y);
      }
    }
  }
  writeFormat(grid, mask);
  return grid as boolean[][];
}

/** How hard it is to read: long runs, squares, false corners, too much of one colour. */
function penalty(grid: boolean[][]): number {
  const size = grid.length;
  const lines = [...grid, ...grid.map((_, x) => grid.map((row) => row[x]))].map((line) => line.map((dark) => (dark ? '1' : '0')).join(''));
  let sum = 0;
  for (const line of lines) {
    for (const [run] of line.matchAll(/0{5,}|1{5,}/g)) sum += run.length - 2;
    for (const corner of ['10111010000', '00001011101']) for (let at = line.indexOf(corner); at >= 0; at = line.indexOf(corner, at + 1)) sum += 40;
  }
  for (let y = 1; y < size; y++) for (let x = 1; x < size; x++) if (grid[y][x] === grid[y - 1][x] && grid[y][x] === grid[y][x - 1] && grid[y][x] === grid[y - 1][x - 1]) sum += 3;
  const dark = grid.flat().filter(Boolean).length / size ** 2;
  return sum + 10 * Math.floor(Math.abs(dark - 0.5) * 20);
}

/** Rows of modules, true for a dark one. Null when the text is too long. */
export function qrOf(text: string): boolean[][] | null {
  // An address is written in ASCII, whatever it holds.
  const bytes = [...encodeURI(decodeURI(text))].map((letter) => letter.charCodeAt(0));
  const version = VERSIONS.findIndex(([blocks, data]) => bytes.length + 2 <= blocks * data);
  if (version < 0) return null;
  const words = codewords(bytes, VERSIONS[version]);
  const empty = frame(21 + 4 * version);
  const all = MASKS.map((_, mask) => fill(empty, words, mask));
  const marks = all.map(penalty);
  return all[marks.indexOf(Math.min(...marks))];
}
