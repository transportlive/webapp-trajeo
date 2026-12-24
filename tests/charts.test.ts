import { barPath, hatchPath, niceMax, niceMinutes, segments, shareFloor } from '@/lib/chart';
import { coverageText, dayMarks, hourMarks, shareMarks } from '@/lib/stats';
import type { DayCount } from '@/models/history';

const at = (iso: string) => Date.parse(iso) / 1000;

describe('charts', () => {
  it('never shows an hour without recording as an hour without bus', () => {
    const { marks, pick } = hourMarks([{ hour: 7, count: 0 }], false);
    const counts = pick((item) => item.count, 0);
    expect([marks[7].missing, counts[7]]).toEqual([false, 0]);
    expect([marks[8].missing, counts[8]]).toEqual([true, null]);
  });
  it('reads an absent hour as zero when everything was recorded', () => {
    const { marks, pick } = hourMarks<{ hour: number; count: number }>([], true);
    expect(marks.some((mark) => mark.missing)).toBe(false);
    expect(pick((item) => item.count, 0)).toEqual(Array(24).fill(0));
  });
  it('keeps days in order with their gaps', () => {
    const days: DayCount[] = [{ date: '2026-12-21', passages: 8, medianDelay: 60 }];
    const { marks, pick } = dayMarks(days, at('2026-12-20T00:00:00Z'), at('2026-12-22T00:00:00Z'), false);
    expect(marks.map((mark) => mark.missing)).toEqual([true, false, true]);
    expect(pick((item) => item.medianDelay, null)).toEqual([null, 60, null]);
  });
  it('tells a day recorded in part from a whole one and from none', () => {
    const day = (date: string, observedShare?: number) => ({ date, passages: 8, medianDelay: 60, observedShare });
    const { marks, pick } = dayMarks(
      [day('2026-12-18', 0.4), day('2026-12-19', 1), day('2026-12-20', 0), day('2026-12-21')],
      at('2026-12-18T00:00:00Z'),
      at('2026-12-21T12:00:00Z'),
      false,
    );
    expect(marks.map((mark) => mark.partial)).toEqual([0.4, undefined, undefined, undefined]);
    expect(marks.map((mark) => mark.missing)).toEqual([false, false, true, false]);
    expect(pick((item) => item.passages, 0)).toEqual([8, 8, null, 8]);
  });
  it('counts the lost days of a week as not recorded', () => {
    const day = (date: string) => ({ date, passages: 8, onTimeShare: 1, networkOnTimeShare: null, observedShare: 1 });
    const { marks } = shareMarks([day('2026-11-02'), day('2026-11-03')], at('2026-01-01T12:00:00Z'), at('2026-12-20T12:00:00Z'), false);
    expect(marks.filter((mark) => mark.partial !== undefined).map((mark) => mark.partial)).toEqual([2 / 7]);
  });
  it('hatches a stretch without leaving it', () => {
    const numbers = hatchPath(10, 8, 100).match(/[\d.]+ [\d.]+/g)!.map((pair) => pair.split(' ').map(Number));
    expect(numbers.length).toBeGreaterThan(20);
    for (const [x, y] of numbers) expect(x >= 10 && x <= 18 && y >= 0 && y <= 100).toBe(true);
  });
  it('groups a year by week and weighs each day', () => {
    const day = (date: string, passages: number, onTimeShare: number | null) => ({ date, passages, onTimeShare, networkOnTimeShare: null });
    const { weekly, marks, pick } = shareMarks([day('2026-12-14', 30, 1), day('2026-12-15', 10, 0), day('2026-12-16', 3, null)], at('2026-01-01T12:00:00Z'), at('2026-12-20T12:00:00Z'), false);
    expect(weekly).toBe(true);
    expect(marks.length).toBeLessThanOrEqual(53);
    expect(pick((week) => week.onTimeShare, null).filter((share) => share !== null)).toEqual([0.75]);
  });
  it('never rounds a partial recording up to a whole one', () => {
    expect(coverageText({ from: 0, to: 1, observedShare: 0.994 })).toMatch(/^99/);
    expect(coverageText({ from: 0, to: 1, observedShare: 0 })).toMatch(/Rien n’a été enregistré/);
  });
  it('starts a line of shares just below its lowest point', () => {
    expect([0.97, 0.72, 0.7, 0.58, 0.04].map(shareFloor)).toEqual([0.8, 0.7, 0.7, 0.5, 0]);
  });
  it('has round axes, holes in lines, and no bar for zero', () => {
    expect([niceMax(0), niceMax(3), niceMax(41), niceMinutes(400)]).toEqual([1, 5, 50, 600]);
    expect(segments([1, 2, null, 3])).toEqual([[0, 1], [3]]);
    expect(barPath(0, 100, 100, 8)).toBe('');
  });
});
