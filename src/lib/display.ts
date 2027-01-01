import type { BoardData } from '@/models/board';
import type { Departure } from '@/models/departure';

/** Secrets look like this: anything else is a link cut while it was copied. */
const SECRET = /^dsp_[A-Za-z0-9_-]{43}$/;
export const readSecret = (hash: string | undefined): string | null => {
  const text = (hash ?? '').replace(/^#/, '');
  return SECRET.test(text) ? text : null;
};
/** After "#", the secret stays in the browser: it is in no request for the page, hence in no log of a server. */
export const displayLink = (origin: string, secret: string) => `${origin}/display#${secret}`;

/** An answer is fresh for that long. The server is asked every 15 seconds. */
export const FRESH_SECONDS = 60;
/** After that the expected times mean nothing any more: those of the timetable are left. */
export const LIVE_SECONDS = 300;

/** How far what is shown can be trusted, by the age of the last answer. */
export type Trust = 'fresh' | 'old' | 'timetable';
export const trustOf = (age: number): Trust => (age <= FRESH_SECONDS ? 'fresh' : age <= LIVE_SECONDS ? 'old' : 'timetable');

/** What is still to come, without the network if need be. */
export function departuresAt(departures: Departure[], now: number, trust: Trust): Departure[] {
  return departures
    .map((departure) => (trust === 'timetable' && !departure.cancelled ? { ...departure, expected: null, live: false } : departure))
    .filter((departure) => (departure.expected ?? departure.scheduled) >= now - 30)
    .sort((a, b) => (a.expected ?? a.scheduled) - (b.expected ?? b.scheduled));
}

/** Seconds before the next question. Failures are spaced out, and screens cut together do not come back together. */
export function nextQuestion(failures: number, retryAfter: number | null, random = Math.random): number {
  const wait = failures === 0 ? 15 : Math.min(120, 15 * 2 ** Math.min(failures - 1, 3));
  return Math.max(wait, retryAfter ?? 0) * (0.85 + random() * 0.3);
}

/** A page left open for weeks is loaded again in the night, to have the last version of the app. */
export const isReloadTime = (openedAt: number, now: number, hour: number) => now - openedAt > 20 * 3600 && hour === 3;

export interface Frame {
  /** Pixels for one point of a design made for 1920 by 1080, or 1080 by 1920. */
  unit: number;
  portrait: boolean;
}

/** Everything grows with the screen, so that it reads as well from across the room. */
export function frameFor(width: number, height: number): Frame {
  const portrait = height > width;
  const unit = portrait ? Math.min(width / 1080, height / 1920) : Math.min(width / 1920, height / 1080);
  return { unit: Math.max(0.3, unit), portrait };
}

/** Columns of a watch: tiles stay wide enough to be read. */
export const columnsFor = (tiles: number, { portrait }: Frame) => (portrait ? (tiles > 5 ? 2 : 1) : tiles <= 1 ? 1 : tiles <= 4 ? 2 : 3);

/** Stops are named only when the board shows several. */
export const namedStops = (data: BoardData) => new Map(new Set(data.stops.map(({ name }) => name)).size > 1 || data.stops.some((stop) => stop.distanceMeters !== null) ? data.stops.map((stop) => [stop.id, stop]) : []);
