import { strings } from '@/i18n';
import type { Caveat, PartFigures, PeriodComparison, PeriodFigures, PeriodUnit, StatisticsPeriod, StatisticsRange, TripFigures } from '@/models/statistics';
import type { ChartMark } from './chart';
import { formatIsoDay, formatMonth } from './time';

export type Measure = 'onTime' | 'delay' | 'cancelled' | 'trips';

/** Under this observed share a point is drawn as incomplete. */
const PARTIAL = 0.9;
/** A difference under this many points is not one. */
const SAME = 0.5;

export function unitOf(period: string): PeriodUnit | null {
  if (/^\d{4}$/.test(period)) return 'year';
  if (/^\d{4}-W\d{2}$/.test(period)) return 'week';
  if (/^\d{4}-\d{2}$/.test(period)) return 'month';
  return /^\d{4}-\d{2}-\d{2}$/.test(period) ? 'day' : null;
}

const longDay = new Intl.DateTimeFormat('fr-BE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const plainDay = new Intl.DateTimeFormat('fr-BE', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const shortDay = new Intl.DateTimeFormat('fr-BE', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const shortMonth = new Intl.DateTimeFormat('fr-BE', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const noon = (date: string) => new Date(`${date}T12:00:00Z`);
const ordinal = (text: string) => text.replace(/(^|\s)1 (?=\p{L})/u, '$11er ');
const capital = (text: string) => text.charAt(0).toLocaleUpperCase('fr-BE') + text.slice(1);

/** "5 mars" */
export const dayName = (date: string) => ordinal(plainDay.format(noon(date)));

/** "Mars 2027", "Semaine 12 de 2027", "Vendredi 5 mars 2027" */
export function periodName(period: string): string {
  switch (unitOf(period)) {
    case 'day':
      return capital(ordinal(longDay.format(noon(period))));
    case 'week':
      return strings.statistics.week(Number(period.slice(6)), Number(period.slice(0, 4)));
    case 'month':
      return capital(formatMonth(period));
    default:
      return period;
  }
}

/** For the column of a list. */
export function periodShortName(period: string): string {
  switch (unitOf(period)) {
    case 'day':
      return shortDay.format(noon(period));
    case 'week':
      return strings.statistics.weekShort(Number(period.slice(6)), Number(period.slice(0, 4)));
    case 'month':
      return capital(shortMonth.format(noon(`${period}-15`)));
    default:
      return period;
  }
}

/** Dates of the period, or how far it goes when it is not over. Null when its name says everything. */
export function periodDates({ unit, from, to, until, complete }: StatisticsPeriod): string | null {
  if (!complete) return until ? strings.statistics.until(dayName(until)) : strings.statistics.notStarted;
  return unit === 'week' ? strings.statistics.dates(dayName(from), dayName(to)) : null;
}

const percentFormat = new Intl.NumberFormat('fr-BE', { maximumFractionDigits: 1 });
/** The server rounds: the smaller the sample, the rounder the share. */
export const formatShare = (share: number) => `${percentFormat.format(share * 100)} %`;

export const formatCount = (count: number | null) => (count === null ? strings.statistics.few : strings.statistics.about(count));

export function observedText({ observedDays, observedShare }: PeriodFigures): string {
  if (observedShare >= 0.995) return strings.statistics.observedAll(observedDays);
  const share = observedShare < 0.01 ? strings.statistics.lessThanOne : formatShare(Math.round(observedShare * 100) / 100);
  return strings.statistics.observed(observedDays, share);
}

/** These make a difference meaningless; the other one only asks for care. */
const BLOCKING: Caveat[] = ['coverage', 'carriers', 'sample'];

export interface Verdict {
  /** Null when nothing honest can be said. */
  difference: string | null;
  warning: string | null;
}

/** What may be said of another period next to the one on the page. */
export function compare(current: PeriodFigures | null, { figures, caveats }: PeriodComparison): Verdict {
  const texts = strings.statistics;
  if (!current || !figures) return { difference: null, warning: null };
  const reasons = caveats.map((caveat) => texts.caveats[caveat] ?? caveat).join(', ');
  // A reason that this app does not know yet is a reason all the same.
  const blocked = caveats.some((caveat) => BLOCKING.includes(caveat) || !(caveat in texts.caveats));
  if (blocked || current.onTimeShare === null || figures.onTimeShare === null) return { difference: null, warning: reasons ? texts.incomparable(reasons) : null };
  const points = (figures.onTimeShare - current.onTimeShare) * 100;
  const size = Math.abs(points);
  const text = texts.points(percentFormat.format(size), size < 2);
  return {
    difference: size < SAME ? texts.same : points > 0 ? texts.better(text) : texts.worse(text),
    warning: reasons ? texts.caveat(reasons) : null,
  };
}

/** One or two lines of values for a measure. */
export function valuesOf(items: (TripFigures | null | undefined)[], measure: Measure): (number | null)[] {
  const read: Record<Measure, (item: TripFigures) => number | null> = {
    onTime: (item) => item.onTimeShare,
    delay: (item) => item.medianDelay,
    // Fewer than five among many is about none: the share would only hide it.
    cancelled: (item) => item.cancelledShare,
    trips: (item) => item.trips,
  };
  return items.map((item) => (item ? read[measure](item) : null));
}

export interface Parts {
  marks: ChartMark[];
  figures: (PeriodFigures | null)[];
  ticks: string[];
}

const tickOf = (period: string) => (unitOf(period) === 'day' ? formatIsoDay(period) : periodShortName(period));

/** The days or months of a period. Those to come are left out: nothing is missing there. */
export function partsOf(parts: PartFigures[], { from, until, complete }: StatisticsPeriod): Parts {
  const last = complete ? null : (until ?? from);
  const past = last === null ? parts : parts.filter(({ period }) => period <= last.slice(0, period.length));
  const marks = past.map(({ period, figures }) => ({
    label: unitOf(period) === 'day' ? formatIsoDay(period) : periodName(period),
    missing: figures === null,
    ...(figures && figures.observedShare < PARTIAL ? { partial: figures.observedShare } : null),
  }));
  const at = past.length > 4 ? [0, past.length >> 1, past.length - 1] : [...new Set([0, past.length - 1])];
  return { marks, figures: past.map(({ figures }) => figures), ticks: past.length ? at.map((index) => tickOf(past[index].period)) : [] };
}

/** The unit to begin with: as long as the history allows, up to a month. */
export function firstPeriod({ from, to, latest }: StatisticsRange): string | null {
  if (!from || !to || !latest) return null;
  const days = (noon(to).getTime() - noon(from).getTime()) / 86_400_000 + 1;
  return days < 7 ? latest.day : days < 28 ? latest.week : latest.month;
}
