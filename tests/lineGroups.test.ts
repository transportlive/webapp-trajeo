import { groupLines } from '@/lib/lineGroups';
import type { Route } from '@/models/route';

let index = 0;
const route = (shortName: string, longName: string, more: Partial<Route> = {}): Route => ({
  index: index++, id: `r${index}`, carrierId: 'city', shortName, longName, color: 'FFCD00', textColor: null, type: 3, kind: 'bus', area: null, ...more,
});
const train = (shortName: string, longName: string) => route(shortName, longName, { carrierId: 'rail', kind: 'train', color: '016AB3' });
const seen = (routes: Route[]) => groupLines(routes).map((group) => [group.route.shortName, group.ids.length, group.detail]);

describe('the lines of a stop', () => {
  it('are one per name on a railway, the busiest first', () => {
    expect(seen([train('S1', 'A -- B'), train('IC', 'A -- C'), train('IC', 'D -- C'), train('IC', 'C -- A')])).toEqual([['IC', 3, null], ['S1', 1, null]]);
  });
  it('keep apart buses of another area, and say which', () => {
    expect(seen([route('1', 'Jambes - Gare', { area: 'Namur' }), route('1', 'Mons - Gare', { area: 'Hainaut' })])).toEqual([['1', 1, 'Namur'], ['1', 1, 'Hainaut']]);
  });
  it('keep apart buses with another course, but not the way back', () => {
    const routes = [route('7', 'Genk - Zutendaal'), route('7', 'Zutendaal - Genk'), route('7', 'Mortsel - Eilandje')];
    expect(seen(routes)).toEqual([['7', 2, 'Genk - Zutendaal'], ['7', 1, 'Mortsel - Eilandje']]);
  });
  it('tell the course when the area is the same', () => {
    expect(seen([route('1', 'A - B', { area: 'Namur' }), route('1', 'C - D', { area: 'Namur' })]).map(([, , detail]) => detail)).toEqual(['A - B', 'C - D']);
  });
  it('never mix carriers nor colours, and follow the numbers', () => {
    const routes = [route('10', 'A - B'), route('2', 'A - B'), route('2', 'A - B', { carrierId: 'other' }), route('2', 'B - A', { color: '000000' })];
    expect(groupLines(routes).map((group) => group.route.shortName)).toEqual(['2', '2', '2', '10']);
  });
});
