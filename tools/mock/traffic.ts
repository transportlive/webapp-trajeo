/** Made-up traffic on the streets of the bus lines: always the same, so that the checks can count on it. */
import type { TrafficSection, TrafficState, TrafficView } from '../../src/models/traffic.ts';
import { pointAlongPath } from '../../src/lib/geo.ts';
import type { Pattern } from './data.ts';
import { patterns, platforms } from './data.ts';
import type { Answer, Call } from './http.ts';
import { Failure, hash, inside, parseBbox } from './http.ts';
import { TRAFFIC, now } from './settings.ts';

const STEP = 40;
const RATIOS: Record<TrafficState, number> = { free: 1, slow: 1.5, jammed: 3 };

function encode(points: { lat: number; lon: number }[]): string {
  let [text, lastLat, lastLon] = ['', 0, 0];
  const push = (delta: number) => {
    let value = delta < 0 ? ~(delta << 1) : delta << 1;
    for (; value >= 0x20; value >>= 5) text += String.fromCharCode((0x20 | (value & 0x1f)) + 63);
    text += String.fromCharCode(value + 63);
  };
  for (const point of points) {
    const [lat, lon] = [Math.round(point.lat * 1e5), Math.round(point.lon * 1e5)];
    push(lat - lastLat);
    push(lon - lastLon);
    [lastLat, lastLon] = [lat, lon];
  }
  return text;
}

type Section = TrafficSection & { lat: number; lon: number; meters: number };
const sections = new Map<string, Section>();

function addSection({ path, stops }: Pattern, at: number) {
  const [first, second] = [stops[at], stops[at + 1]];
  const key = `${first.id}/${second.id}`;
  const meters = second.along - first.along;
  if (sections.has(key) || meters < 100) return;
  const steps = Math.ceil(meters / STEP);
  const points = Array.from({ length: steps + 1 }, (_, index) => pointAlongPath(path, first.along + (meters * index) / steps));
  const draw = hash(key);
  const state: TrafficState = draw % 12 === 0 ? 'jammed' : draw % 12 < 4 ? 'slow' : 'free';
  sections.set(key, {
    id: sections.size, state, line: encode(points), ratio: RATIOS[state], trips: 3 + (draw % 2), minutes: 12 + (draw % 8),
    reference: TRAFFIC === 'first' ? 'timetable' : 'usual',
    from: platforms.get(first.id)!.name, to: platforms.get(second.id)!.name,
    ...points[steps >> 1], meters: Math.round(meters),
  });
}
for (const pattern of patterns) if (pattern.kind === 'bus' && pattern.shape) pattern.stops.slice(1).forEach((_, at) => addSection(pattern, at));

/** One street in three is known, as in the centre of Namur at rush hour. */
const isKnown = ({ id }: Section) => id % 3 === 0;

export async function trafficRoutes({ key, params }: Call): Promise<Answer | undefined> {
  if (key !== 'GET /v1/traffic') return undefined;
  if (TRAFFIC === 'none') throw new Failure(404, 'not_found');
  const bbox = parseBbox(params.get('bbox'));
  if (!bbox) throw new Failure(400, 'bad_request');
  const near = [...sections.values()].filter((section) => inside(bbox, section));
  const known = near.filter(isKnown);
  const sum = (list: Section[]) => list.reduce((total, { meters }) => total + meters, 0);
  const of = (state: TrafficState) => sum(known.filter((section) => section.state === state));
  const time = Math.floor(now() / 60) * 60;
  const view: TrafficView = {
    time,
    demo: true,
    windowMinutes: 20,
    area: { servedMeters: sum(near), freeMeters: of('free'), slowMeters: of('slow'), jammedMeters: of('jammed') },
    items: known.map(({ lat: _lat, lon: _lon, meters: _meters, ...section }) => section),
  };
  return { json: view, etag: `"${time}-${bbox.join()}"` };
}
