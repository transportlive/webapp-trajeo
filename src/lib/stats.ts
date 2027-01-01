import type { Coverage } from '@/models/history';
import type { ZoneArea } from '@/models/zone';
import { strings } from '@/i18n';
import type { ChartMark } from '@/lib/chart';
import { datesBetween } from './brussels';
import { formatClock, formatDate, formatDay, formatIsoDay, formatRadius } from './time';

/** Beyond this many days, one mark per week: a year of days is thinner than a pixel. */
const MAX_DAYS = 62;

const mondayOf = (date: string) => {
  const day = new Date(`${date}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.toISOString().slice(0, 10);
};

/** Under this number the server gives no statistic. */
export const MIN_SAMPLE = 5;
/** Under this one the figures are shown with a warning. */
const SMALL_SAMPLE = 30;
export const isSmall = (count: number) => count > 0 && count < SMALL_SAMPLE;

/** A number that is safe to show: what is under the threshold is unknown, not zero. */
export const enough = (count: number | null) => (count === null || count < MIN_SAMPLE ? null : count);

export const percent = (share: number) => Math.round(share * 100);

/** Whole minutes, with the direction when the bus is early. */
export function delayText(seconds: number): string {
  return strings.stats.delaySign(Math.round(seconds / 60) || 0);
}

export function coverageText({ observedShare }: Coverage): string {
  if (observedShare <= 0) return strings.stats.coverageNone;
  if (observedShare < 0.01) return strings.stats.coverageLow;
  // Never rounded up to "whole".
  return strings.stats.coverage(observedShare >= 0.995 ? 100 : Math.min(99, percent(observedShare)));
}

/** Circle and hours that the server counted. The year is written when the days alone would be ambiguous. */
export function countedText({ radiusMeters, from, to }: ZoneArea): string {
  const day = to - from > 300 * 86_400 ? formatDate : formatDay;
  const moment = (time: number) => strings.stats.moment(day(time), formatClock(time));
  return strings.stats.counted(formatRadius(radiusMeters), moment(from), moment(to));
}

interface Marks<T> {
  marks: ChartMark[];
  /** One value per mark. `zero` stands for a mark the server left out although everything was recorded. */
  pick: (value: (item: T) => number | null, zero: number | null) => (number | null)[];
}

/** Part of a mark that was recorded. Null when the server does not say. */
type Observed = { observedShare?: number | null };
/** Under this share a mark is shown as incomplete: a few lost minutes a day change nothing to read. */
const PARTIAL = 0.9;

function align<T extends object, K>(keys: K[], byKey: Map<K, T>, label: (key: K) => string, complete: boolean): Marks<T> {
  const shareOf = (item: T) => (item as Observed).observedShare ?? null;
  const known = (key: K) => {
    const item = byKey.get(key);
    // Sent, but nothing was recorded: the same as a mark left out.
    return item !== undefined && shareOf(item) !== null && shareOf(item)! <= 0 ? undefined : item;
  };
  return {
    marks: keys.map((key) => {
      const item = known(key);
      const share = item === undefined ? null : shareOf(item);
      return {
        label: label(key),
        missing: item === undefined && (!complete || byKey.has(key)),
        ...(share !== null && share < PARTIAL ? { partial: share } : null),
      };
    }),
    pick: (value, zero) =>
      keys.map((key) => {
        const item = known(key);
        if (item === undefined && byKey.has(key)) return null;
        return item === undefined ? (complete ? zero : null) : value(item);
      }),
  };
}

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
export const hourTicks = () => [0, 12, 23].map(strings.time.hour);

/** The 24 hours of a day. An hour absent from the answer was not recorded, unless the whole period was. */
export const hourMarks = <T extends { hour: number }>(items: T[], complete: boolean): Marks<T> =>
  align(HOURS, new Map(items.map((item) => [item.hour, item])), strings.time.hour, complete);

export function dayMarks<T extends { date: string }>(items: T[], from: number, to: number, complete: boolean): Marks<T> & { ticks: string[] } {
  const dates = datesBetween(from, to);
  const ticks = dates.length > 4 ? [dates[0], dates[dates.length >> 1], dates[dates.length - 1]] : [...new Set([dates[0], dates[dates.length - 1]])];
  return { ...align(dates, new Map(items.map((item) => [item.date, item])), formatIsoDay, complete), ticks };
}

interface ShareDay extends Observed {
  date: string;
  passages: number;
  onTimeShare: number | null;
  networkOnTimeShare: number | null;
}

/** Mean of the known shares, each day weighing as much as its passages. */
function meanShare(days: ShareDay[], name: 'onTimeShare' | 'networkOnTimeShare'): number | null {
  let sum = 0;
  let weight = 0;
  for (const day of days) {
    const value = day[name];
    if (value === null || day.passages <= 0) continue;
    sum += value * day.passages;
    weight += day.passages;
  }
  return weight > 0 ? sum / weight : null;
}

/** Recorded part of a week: a day the server left out was not recorded, unless the whole period was. */
function weekShare(week: string, dates: string[], days: ShareDay[], complete: boolean): number | null {
  if (!days.some((day) => typeof day.observedShare === 'number')) return null;
  const inWeek = dates.filter((date) => mondayOf(date) === week);
  const sum = inWeek.reduce((total, date) => {
    const day = days.find((item) => item.date === date);
    return total + (day ? (day.observedShare ?? 1) : complete ? 1 : 0);
  }, 0);
  return inWeek.length ? sum / inWeek.length : null;
}

/** Punctuality per day, or per week over a long period. */
export function shareMarks(items: ShareDay[], from: number, to: number, complete: boolean): Marks<ShareDay> & { ticks: string[]; weekly: boolean } {
  const dates = datesBetween(from, to);
  if (dates.length <= MAX_DAYS) return { ...dayMarks(items, from, to, complete), weekly: false };
  const groups = new Map<string, ShareDay[]>();
  for (const item of items) groups.set(mondayOf(item.date), [...(groups.get(mondayOf(item.date)) ?? []), item]);
  const weeks = [...new Set(dates.map(mondayOf))];
  const byWeek = new Map(
    [...groups].map(([date, days]) => [
      date,
      {
        date,
        passages: days.reduce((sum, day) => sum + day.passages, 0),
        onTimeShare: meanShare(days, 'onTimeShare'),
        networkOnTimeShare: meanShare(days, 'networkOnTimeShare'),
        observedShare: weekShare(date, dates, days, complete),
      },
    ]),
  );
  // The period may start in the middle of a week: that week is named after its first day in it.
  const inPeriod = (monday: string) => (monday < dates[0] ? dates[0] : monday);
  return {
    ...align(weeks, byWeek, (monday) => strings.stats.weekOf(formatIsoDay(inPeriod(monday))), complete),
    ticks: [dates[0], weeks[weeks.length >> 1], dates[dates.length - 1]],
    weekly: true,
  };
}
