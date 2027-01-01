import type { Itinerary, PlanLeg } from '@/models/itinerary';
import { journeyLink, journeyOf, parseJourney, sameJourney } from '@/lib/journeyLink';

const leg = (part: Partial<PlanLeg>): PlanLeg => ({ mode: 'bus', from: { lat: 0, lon: 0 }, to: { lat: 0, lon: 0 }, departure: 1_800_000_600, arrival: 1_800_001_200, stops: [], shape: null, ...part });
const itinerary = (routeId: string, scheduledDeparture: number): Itinerary => ({
  departure: 1_800_000_000, arrival: 1_800_001_500, transfers: 0, walkMeters: 200,
  legs: [leg({ mode: 'walk', departure: 1_800_000_000, arrival: 1_800_000_500 }), leg({ carrierId: 'tec', routeId, scheduledDeparture })],
});
const from = { lat: 50.4538, lon: 3.9423, name: 'Rue de Nimy 12, Mons (Hainaut) & co, 50%' };
const to = { lat: 50.4669, lon: 4.8675, name: '' };
const journey = journeyOf(itinerary('tec:H2,1é', 1_800_000_540), from, to, 1000);

test('a link gives the same journey back, whatever the names hold', () => {
  const link = journeyLink('https://trajeo.be', journey);
  expect(parseJourney(new URL(link).hash)).toEqual(journey);
});

test('the places are after the "#", which no browser sends', () => {
  const { pathname, search, hash } = new URL(journeyLink('https://trajeo.be', journey));
  expect([pathname, search]).toEqual(['/itinerary', '']);
  // Nothing that a messaging app reads as formatting or as the end of the link.
  expect(hash).not.toMatch(/[\s*_~()!']/);
});

test('a journey is the same when its lines and its first timetable are', () => {
  const same = itinerary('tec:H2,1é', 1_800_000_540);
  expect(sameJourney(journey, [itinerary('tec:other', 1_800_000_540), itinerary('tec:H2,1é', 1_800_002_340), same])).toBe(same);
  expect(sameJourney(journey, [itinerary('tec:other', 1_800_000_540)])).toBeNull();
});

test('a delay at the moment of sharing is left out of the search: the bus may catch up', () => {
  // The bus of 1 800 000 000 is announced ten minutes late.
  const late = itinerary('tec:H2,1é', 1_800_000_000);
  expect(journeyOf(late, from, to, 1000).at).toBe(late.departure - 600);
  // Early, or without a timetable: the time that is shown.
  expect(journeyOf(itinerary('tec:H2,1é', 1_800_000_900), from, to, 1000).at).toBe(late.departure);
});

test('a link made by anyone cannot carry something else', () => {
  const good = new URL(journeyLink('https://trajeo.be', journey)).hash;
  for (const bad of ['', '#', '#x=1', good.replace(/at=\d+/, 'at=1e99'), good.replace(/from=[^&]+/, 'from=95.0%2C4.0%2Cx'), good.replace(/from=[^&]+/, ''), good.replace(/by=[^&]+/, 'by=%3Cb%3E'), good.replace(/lines=[^&]*/, `lines=${'a%2C'.repeat(40)}`), good.replace(/lines=[^&]*/, 'lines=%25E9')]) {
    expect(parseJourney(bad)).toBeNull();
  }
  const long = parseJourney(good.replace(/from=[^&]+/, `from=50.1%2C4.1%2Ca%0A%E2%80%AE${'b'.repeat(500)}`))!;
  expect(long.from.name).toHaveLength(120);
  expect(long.from.name.startsWith('a b')).toBe(true);
  expect(parseJourney(good.replace(/walk=\d+/, 'walk=999999'))!.maxWalkMeters).toBe(1000);
});
