import { datesBetween, fromWallClock, parseDateTime, wallClock } from '@/lib/brussels';

const at = (iso: string) => Date.parse(iso) / 1000;

describe('local time', () => {
  it('stays right on the days the clock changes', () => {
    expect(parseDateTime('28/03/2027', '12:00')).toBe(at('2027-03-28T10:00:00Z'));
    expect(parseDateTime('31/10/2027', '12:00')).toBe(at('2027-10-31T11:00:00Z'));
    const instant = at('2026-12-23T21:00:00Z');
    expect(fromWallClock(wallClock(instant))).toBe(instant);
  });
  it('refuses dates and times that do not exist', () => {
    for (const [date, time] of [['31/02/2027', '10:00'], ['1/1/27', '10:00'], ['01/01/2027', '24:00'], ['', '']]) expect(parseDateTime(date, time)).toBeNull();
  });
  it('lists every local date touched, the last one excluded at midnight', () => {
    expect(datesBetween(at('2026-12-22T22:30:00Z'), at('2026-12-23T23:00:00Z'))).toEqual(['2026-12-22', '2026-12-23']);
  });
});
