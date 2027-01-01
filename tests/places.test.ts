import { erasePlaces, lacksNumber, looksLikeAddress, placeLines, places, rememberPlace, withoutNumbers } from '@/features/places';
import { readPick } from '@/features/picker';
import { radiusToRatio, ratioToRadius, snapRadius } from '@/features/zone';

describe('places', () => {
  it('splits the label of an address, and says when its number is unknown', () => {
    const street = { kind: 'street' as const, label: 'Rue de Fernelmont, 5020 Champion', postalCode: '5020', municipality: 'Namur', lat: 0, lon: 0 };
    expect(placeLines(street)).toEqual({ title: 'Rue de Fernelmont', detail: '5020 Champion (Namur)' });
    expect(placeLines({ ...street, kind: 'place', label: '5000 Beez (Namur)', postalCode: '5000' })).toEqual({ title: '5000 Beez (Namur)', detail: '' });
    expect(lacksNumber('rue de fernelmont 999', [street])).toBe(true);
    expect(lacksNumber('rue de fernelmont 5020', [street])).toBe(false);
    expect(lacksNumber('place du 11 novembre', [{ ...street, label: 'Place du 11 Novembre, 5020 Champion' }])).toBe(false);
  });
  it('keeps six recent ones, the last first, and erases everything at once', () => {
    for (let i = 0; i < 8; i++) rememberPlace({ name: `P${i}`, lat: 50 + i, lon: 5 });
    rememberPlace({ name: 'P5', lat: 55, lon: 5 });
    expect(places.get().recent.map((place) => place.name)).toEqual(['P5', 'P7', 'P6', 'P4', 'P3', 'P2']);
    places.set({ home: { name: 'H', lat: 50, lon: 5 } });
    erasePlaces();
    expect(places.get()).toMatchObject({ home: null, work: null, recent: [] });
  });
  it('knows what may be an address, and never sends it in a URL', () => {
    for (const text of ['rue de fer', 'Rue de Fer 12 namur', '12 rue de fer', 'grand place 3', 'av. reine astrid', 'Hauptstraße 5', 'fer 12b', 'Kerkstraat', 'Gentsesteenweg 12', 'Koningin Astridlaan', 'church road']) expect([text, looksLikeAddress(text)]).toEqual([text, true]);
    for (const text of ['gare', 'liège guillemins', '71', '54R', 'namur', 'placet']) expect([text, looksLikeAddress(text)]).toEqual([text, false]);
    expect(withoutNumbers('rue de fer 12b, namur')).toBe('rue de fer namur');
  });
  it('accepts only the known questions from an address', () => {
    expect([readPick('from'), readPick('hack'), readPick(['from'])]).toEqual(['from', undefined, undefined]);
  });
});

describe('zone', () => {
  it('keeps the radius round and inside its limits', () => {
    expect([snapRadius(20), snapRadius(637), snapRadius(1240), snapRadius(9000)]).toEqual([250, 750, 1250, 5000]);
    for (const radius of [250, 500, 1500, 5000]) expect(ratioToRadius(radiusToRatio(radius))).toBe(radius);
  });
});
