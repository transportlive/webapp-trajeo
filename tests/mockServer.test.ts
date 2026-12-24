import { geocode } from '../tools/mock/addresses';
import { readZone, zoneHistory } from '../tools/mock/statistics';

const HOUR = 3600;
const DAY = 86_400;

describe('development server', () => {
  const now = Date.parse('2026-12-23T12:00:00Z') / 1000;
  it('finds an address whatever the order, the case and the accents', () => {
    const [first] = geocode({ query: '12 RUE DE FER namur' }).items;
    expect(first.label).toContain('Rue de Fer 12');
    expect(() => geocode({ query: 'panne' })).toThrow();
  });
  it('tells recorded silence from missing recording', () => {
    const stop = geocode({ query: 'rue de fer 12 nam' }).items[0];
    const zone = readZone({ center: { lat: stop.lat, lon: stop.lon }, radiusMeters: 500, from: now - 7 * DAY, to: now }, now, 30 * DAY);
    const { coverage, days, passages } = zoneHistory(zone, now);
    expect(coverage.observedShare).toBeGreaterThan(0.5);
    expect(coverage.observedShare).toBeLessThan(1);
    expect(days.length).toBeLessThan(8);
    // Each number is rounded on its own: close to the total, not equal.
    expect(Math.abs(days.reduce((sum, day) => sum + (day.passages ?? 0), 0) - passages!)).toBeLessThanOrEqual(5 * (days.length + 1));
    expect(() => readZone({ ...zone, radiusMeters: 50 }, now, 30 * DAY)).toThrow();
    expect(() => readZone({ ...zone, from: now - 2 * HOUR }, now, 30 * DAY, 1800)).toThrow();
  });
});
