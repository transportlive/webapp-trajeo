import { strings } from '@/i18n';

const TIME_ZONE = 'Europe/Brussels';

const clockFormat = new Intl.DateTimeFormat('fr-BE', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: TIME_ZONE });
const weekdayFormat = new Intl.DateTimeFormat('fr-BE', { timeZone: TIME_ZONE, weekday: 'short' });
const dayFormat = new Intl.DateTimeFormat('fr-BE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: TIME_ZONE });
const dateFormat = new Intl.DateTimeFormat('fr-BE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: TIME_ZONE });
const monthFormat = new Intl.DateTimeFormat('fr-BE', { month: 'long', year: 'numeric', timeZone: TIME_ZONE });

export const formatClock = (seconds: number) => clockFormat.format(seconds * 1000);
/** "mar. 20:39", for a period that spans two days. */
export const formatWeekdayClock = (seconds: number) => `${weekdayFormat.format(seconds * 1000)} ${formatClock(seconds)}`;
/** French says "1er février", which the formatter does not. */
const ordinal = (text: string) => text.replace(/(^|\s)1 (?=\p{L})/u, '$11er ');
export const formatDay = (seconds: number) => ordinal(dayFormat.format(seconds * 1000));
export const formatDate = (seconds: number) => ordinal(dateFormat.format(seconds * 1000));

const isoDayFormat = new Intl.DateTimeFormat('fr-BE', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
/** "2026-12-24" to "jeu. 24 déc.". */
export const formatIsoDay = (date: string) => ordinal(isoDayFormat.format(new Date(`${date}T12:00:00Z`)));

/** "2026-12" to "décembre 2026". */
export function formatMonth(month: string): string {
  const date = new Date(`${month.slice(0, 7)}-15T12:00:00Z`);
  return Number.isNaN(date.getTime()) ? month : monthFormat.format(date);
}

export type DelayState = 'early' | 'onTime' | 'late' | 'veryLate' | 'unknown';

export function delayState(delay: number | null | undefined): DelayState {
  if (delay === null || delay === undefined) return 'unknown';
  if (delay < -60) return 'early';
  if (delay < 180) return 'onTime';
  return delay < 600 ? 'late' : 'veryLate';
}

/** Rounded down: announcing more delay than there is makes people miss the bus. */
export const delayMinutes = (delay: number) => Math.floor(Math.abs(delay) / 60);

export function formatDelay(delay: number | null | undefined): string {
  switch (delayState(delay)) {
    case 'early':
      return strings.delay.early(delayMinutes(delay!));
    case 'onTime':
      return strings.delay.onTime;
    case 'late':
    case 'veryLate':
      return strings.delay.late(delayMinutes(delay!));
    default:
      return strings.delay.unknown;
  }
}

/** For a vehicle on the road: without a known gap, it is not "as planned" either. */
export const formatVehicleDelay = (delay: number | null | undefined) =>
  delay === null || delay === undefined ? strings.delay.unmeasured : formatDelay(delay);

export type Freshness = 'live' | 'aging' | 'stale' | 'lost';

export function freshnessOf(ageSeconds: number): Freshness {
  if (ageSeconds < 45) return 'live';
  if (ageSeconds < 180) return 'aging';
  return ageSeconds <= 600 ? 'stale' : 'lost';
}

export function formatAge(ageSeconds: number): string {
  const age = Math.max(0, Math.floor(ageSeconds));
  if (age < 60) return strings.freshness.seconds(age);
  if (age < 3600) return strings.freshness.minutes(Math.floor(age / 60));
  return strings.freshness.hours(Math.floor(age / 3600));
}

/** "4 min" under an hour, "14:32" beyond. */
export function formatDeparture(at: number, now: number): string {
  const seconds = at - now;
  if (seconds < -60) return formatClock(at);
  if (seconds < 60) return strings.time.now;
  return seconds < 3600 ? strings.time.minutes(Math.floor(seconds / 60)) : formatClock(at);
}

export function formatDuration(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return strings.time.minutes(minutes);
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;
}

/** Exact, unlike a distance: a circle of 1,25 km is not one of 1,3 km. */
export const formatRadius = (meters: number) =>
  meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toLocaleString('fr-BE', { maximumFractionDigits: 2 })} km`;

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters / 10) * 10} m`;
  return `${(meters / 1000).toLocaleString('fr-BE', { maximumFractionDigits: 1 })} km`;
}

/** Rounded to 5 km/h: the app shows a service, it does not watch a driver. */
export function formatSpeed(speedKmh: number | null | undefined): string | null {
  if (speedKmh === null || speedKmh === undefined) return null;
  if (speedKmh < 3) return strings.vehicle.stopped;
  return `${Math.max(5, Math.round(speedKmh / 5) * 5)} km/h`;
}
