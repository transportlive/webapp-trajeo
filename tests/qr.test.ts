import { correctionOf, formatBits, qrOf } from '@/lib/qr';

const draw = (grid: boolean[][]) => grid.map((row) => row.map((dark) => (dark ? '#' : '.')).join(''));

describe('QR code', () => {
  it('has the correction and the format of the standard', () => {
    // "HELLO WORLD", version 1, level M: the example of the usual tutorials.
    const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
    expect(correctionOf(data, 10)).toEqual([196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
    expect(formatBits(0).toString(2)).toBe('101010000010010');
    expect(formatBits(5).toString(2).padStart(15, '0')).toBe('100000011001110');
  });
  it('grows with the text, up to its largest version', () => {
    const sizes = [14, 15, 26, 27, 42, 43, 62, 63, 84, 85, 106].map((length) => qrOf('a'.repeat(length))?.length);
    expect(sizes).toEqual([21, 25, 25, 29, 29, 33, 33, 37, 37, 41, 41]);
    expect(qrOf('a'.repeat(107))).toBeNull();
  });
  it('has its three corners, its dotted lines and its dark module', () => {
    const grid = qrOf('https://example.org/boards/connect')!;
    const rows = draw(grid);
    const size = rows.length;
    const corner = ['#######', '#.....#', '#.###.#', '#.###.#', '#.###.#', '#.....#', '#######'];
    corner.forEach((line, y) => {
      expect(rows[y].slice(0, 8)).toBe(`${line}.`);
      expect(rows[y].slice(-8)).toBe(`.${line}`);
      expect(rows[size - 7 + y].slice(0, 8)).toBe(`${line}.`);
    });
    for (let i = 8; i < size - 8; i++) expect([grid[6][i], grid[i][6]]).toEqual([i % 2 === 0, i % 2 === 0]);
    expect(grid[size - 8][8]).toBe(true);
  });
});
