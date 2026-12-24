import { platformChange, walkInstruction, walkSummary } from '@/lib/transfer';
import type { PlanLeg, PlanPlace } from '@/models/itinerary';

const place = (name: string | null, stopId: string, platform: string | null = null): PlanPlace => ({ name, stopId, platform, lat: 50, lon: 4 });
const leg = (mode: PlanLeg['mode'], from: PlanPlace, to: PlanPlace, seconds: number): PlanLeg => ({ mode, from, to, departure: 1000, arrival: 1000 + seconds, stops: [], shape: null });
const trip = (from: PlanPlace, to: PlanPlace, seconds: number, then: PlanLeg['mode'] = 'train') => [
  leg('train', place('A', 'a'), from, 600),
  leg('walk', from, to, seconds),
  leg(then, to, place('B', 'b'), 600),
];
const texts = (legs: PlanLeg[]) => [walkSummary(legs, 1), walkInstruction(legs, 1)];

describe('a short walk between two rides', () => {
  it('is a change of platform inside one place, with its name when known', () => {
    expect(texts(trip(place('Bruxelles-Nord', 'n8'), place('Bruxelles-Nord', 'n4'), 0))).toEqual(['changer de quai', 'Changer de quai']);
    expect(texts(trip(place('Bruxelles-Nord', 'n8'), place('Bruxelles-Nord', 'n4', '4'), 32))).toEqual(['changer de quai (voie 4)', 'Changer de quai\u00a0: voie 4']);
    expect(walkInstruction(trip(place('Gembloux Gare', 'g3', '3'), place('Gembloux Gare', 'g12', '12'), 60, 'bus'), 1)).toBe('Changer de quai\u00a0: quai 12');
  });
  it('stays a walk when it is longer, or leads to another place', () => {
    expect(texts(trip(place('Bruxelles-Midi', 'm7'), place('Bruxelles-Midi', 'm12'), 100))).toEqual(['marche 2 min', 'Marcher 2 min jusqu’à Bruxelles-Midi']);
    expect(platformChange(trip(place('Bruxelles-Schuman', 's1'), place('Schuman', 's2'), 56), 1)).toBeNull();
  });
  it('is not a change of platform on the same one, nor at an end of the trip', () => {
    expect(platformChange(trip(place('Trone', 't'), place('Trone', 't'), 0), 1)).toBeNull();
    const ends = [leg('walk', place('Namur', 'x'), place('Namur', 'y'), 30), leg('bus', place('Namur', 'y'), place('B', 'b'), 60)];
    expect(platformChange(ends, 0)).toBeNull();
    expect(platformChange([...ends].reverse(), 1)).toBeNull();
  });
});
