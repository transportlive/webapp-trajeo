/** Wall-clock time in Brussels, whatever the clock of the device says. */
const partsFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Brussels',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

/** The local time of an instant, counted as if Brussels were on UTC. */
export function wallClock(seconds: number): number {
  const parts = Object.fromEntries(partsFormat.formatToParts(seconds * 1000).map(({ type, value }) => [type, Number(value)]));
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second) / 1000;
}

/** Inverse of `wallClock`. The offset is read at the target, so that days with a clock change stay right. */
export function fromWallClock(target: number): number {
  const guess = target - (wallClock(target) - target);
  return target - (wallClock(guess) - guess);
}

/** "07:45" in seconds since midnight, null when it is not a time. */
export function parseTime(time: string): number | null {
  const match = /^([01]?\d|2[0-3])[:h.]([0-5]\d)$/.exec(time.trim());
  return match ? Number(match[1]) * 3600 + Number(match[2]) * 60 : null;
}

/** Instant of "24/05/2026" and "07:45", null when one of them is not valid. */
export function parseDateTime(date: string, time: string): number | null {
  const match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(date.trim());
  const seconds = parseTime(time);
  if (!match || seconds === null) return null;
  const [day, month, year] = match.slice(1).map(Number);
  const midnight = new Date(Date.UTC(year, month - 1, day));
  if (midnight.getUTCMonth() !== month - 1 || midnight.getUTCDate() !== day) return null;
  return fromWallClock(midnight.getTime() / 1000 + seconds);
}

const isoDay = (wall: number) => new Date(wall * 1000).toISOString().slice(0, 10);

/** "2026-05-24" of an instant. */
export const localDate = (seconds: number) => isoDay(wallClock(seconds));
/** "24/05/2026" of an instant, as typed in a field. */
export const dateField = (seconds: number) => localDate(seconds).split('-').reverse().join('/');

/** Every local date a period touches. */
export function datesBetween(from: number, to: number): string[] {
  const dates: string[] = [];
  const last = wallClock(Math.max(from, to - 1));
  for (let day = Math.floor(wallClock(from) / 86_400) * 86_400; day <= last; day += 86_400) dates.push(isoDay(day));
  return dates;
}
