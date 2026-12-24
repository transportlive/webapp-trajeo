import { readableName, splitPlatform, townOf } from '../tools/mock/names';

describe('names of the development server', () => {
  it.each([
    ['LIEGE Place St-Lambert', 'Liege Place St-Lambert', 'Liege'],
    ['LA LOUVIERE Place Maugretout', 'La Louviere Place Maugretout', 'La Louviere'],
    ["BRAINE-L'ALLEUD Gare", "Braine-l'Alleud Gare", "Braine-l'Alleud"],
    ['LEUZE-EN-HAINAUT SNCB', 'Leuze-en-Hainaut SNCB', 'Leuze-en-Hainaut'],
    ['Gare centrale', 'Gare centrale', null],
  ])('reads %s', (raw, name, town) => {
    expect(readableName(raw)).toBe(name);
    expect(townOf(raw)).toBe(town);
  });

  it('takes the platform off the name, not a street that is a quay', () => {
    expect(splitPlatform('Charleroi Gare Centrale - Quai 01 (M)')).toEqual({ name: 'Charleroi Gare Centrale', platform: '01' });
    expect(splitPlatform('Menen Station/SNCB - Perron/Quai 1')).toEqual({ name: 'Menen Station/SNCB', platform: '1' });
    expect(splitPlatform('Liege Quai de Rome')).toEqual({ name: 'Liege Quai de Rome', platform: null });
  });
});
