import { readFileSync } from 'node:fs';
import { APP_NAME } from '@/config';
import { parseBirthDate } from '@/features/account';
import { isLevelUp } from '@/features/preferences';
import { frameAt } from '@/features/past';
import { brusselsTime } from '@/features/trip';
import { decodePolyline, distanceMeters } from '@/lib/geo';
import { formatHeadsign, formatStopName, normalizeText, zoneOf } from '@/lib/network';
import { delayState, formatClock, formatDelay, formatDeparture, formatDistance, formatDuration, formatVehicleDelay, freshnessOf } from '@/lib/time';
import type { LiveFrame } from '@/live/frame';
import { contrastRatio, getSignColors } from '@/theme/signColors';
import { brand, palettes } from '@/theme/tokens';

const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8')) as { name: string; short_name: string };
const at = (iso: string) => Date.parse(iso) / 1000;

describe('time', () => {
  it('always uses the time of Brussels', () => {
    expect(formatClock(at('2026-12-23T19:05:00Z'))).toBe('20:05');
    expect(formatClock(at('2026-07-01T19:05:00Z'))).toBe('21:05');
  });

  it('rounds a delay down and names every state', () => {
    expect(delayState(null)).toBe('unknown');
    expect(formatDelay(0)).toBe('à l’heure');
    expect(formatDelay(6 * 60 + 59)).toContain('6 min');
    expect(formatDelay(-150)).toContain('2 min');
    expect(formatDelay(null)).not.toBe(formatVehicleDelay(null));
  });

  it('shows minutes when near and the clock when far', () => {
    const now = at('2026-12-23T19:00:00Z');
    expect(formatDeparture(now + 185, now)).toBe('3 min');
    expect(formatDeparture(now + 3 * 3600, now)).toBe('23:00');
  });

  it('ages a position', () => {
    expect([5, 100, 400, 900].map(freshnessOf)).toEqual(['live', 'aging', 'stale', 'lost']);
  });

  it('formats durations and distances', () => {
    expect(formatDuration(54 * 60)).toBe('54 min');
    expect(formatDuration(63 * 60)).toMatch(/^1\sh\s03$/);
    expect(formatDistance(1240)).toMatch(/^1,2\skm$/);
  });
});

describe('brusselsTime', () => {
  const now = at('2026-12-23T19:00:00Z');
  it('turns a wall clock into an instant, in winter and in summer', () => {
    expect(brusselsTime(now, '08:30', 1)).toBe(at('2026-12-24T07:30:00Z'));
    expect(brusselsTime(at('2026-07-01T19:00:00Z'), '8:30', 0)).toBe(at('2026-07-01T06:30:00Z'));
    // The clocks change in the night of 28 March 2027.
    expect(brusselsTime(at('2027-03-27T19:00:00Z'), '08:30', 1)).toBe(at('2027-03-28T06:30:00Z'));
    expect(brusselsTime(now, '25:00', 0)).toBeNull();
  });
});

describe('stop names', () => {
  it('separates the locality from the stop', () => {
    expect(formatStopName('POULSEUR Eglise')).toEqual({ stop: 'Eglise', locality: 'Poulseur' });
    expect(formatStopName('MONTIGNIES-SUR-SAMBRE Sainte-Thérèse')).toEqual({ stop: 'Sainte-Thérèse', locality: 'Montignies-sur-Sambre' });
    expect(formatStopName('JEMEPPE gare routière')).toEqual({ stop: 'Gare routière', locality: 'Jemeppe' });
    expect(formatStopName('Liège, place St-Lambert')).toEqual({ stop: 'Place St-Lambert', locality: 'Liège' });
    expect(formatStopName('Aéroport')).toEqual({ stop: 'Aéroport', locality: null });
  });
  it('formats, normalises and locates', () => {
    expect(formatHeadsign('LIEGE Opéra')).toBe('Liege Opéra');
    expect(normalizeText('  Thier-à-Liège ')).toBe('thier a liege');
    expect(zoneOf('N2480-19463')).toBe('Namur');
  });
});

describe('geometry', () => {
  it('decodes the reference polyline', () => {
    expect(decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@')).toEqual([[-120.2, 38.5], [-120.95, 40.7], [-126.453, 43.252]]);
  });
  it('measures a known distance', () => {
    // Namur to Liège stations, about 49 km.
    expect(distanceMeters(50.4688, 4.8622, 50.6244, 5.5667) / 1000).toBeCloseTo(52.6, 0);
  });
});

describe('sign colours', () => {
  it('stays readable for any route colour, in both themes', () => {
    for (const scheme of ['light', 'dark'] as const) {
      for (const color of ['FFCD00', '000000', 'FFFFFF', '0055A4', '7F7F7F', null, 'broken']) {
        const { body, text } = getSignColors(color, scheme);
        expect(contrastRatio(body, text)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
  it('keeps labels readable on buttons and badges', () => {
    for (const palette of Object.values(palettes)) {
      expect(contrastRatio(palette.accentOn, palette.accent)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(palette.accent, palette.accentSoft)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(palette.ink, palette.accentSoft)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrastRatio(brand.onNavy, brand.navy)).toBeGreaterThanOrEqual(7);
    expect(contrastRatio(brand.honey, brand.navy)).toBeGreaterThanOrEqual(3);
  });
  it('keeps text contrast in both palettes', () => {
    for (const palette of Object.values(palettes)) {
      for (const surface of [palette.base, palette.raised, palette.sunken]) {
        for (const ink of [palette.ink, palette.inkSecondary, palette.accent, palette.danger, palette.late]) {
          expect(contrastRatio(ink, surface)).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });
});

describe('frameAt', () => {
  const frames = [1000, 1030, 1060].map((feedTime): LiveFrame => ({ kind: 'snapshot', feedTime, vehicles: [], removed: [] }));
  it('returns the last frame before the time, and nothing inside a gap', () => {
    expect(frameAt(frames, 1045)?.feedTime).toBe(1030);
    expect(frameAt(frames, 1060)?.feedTime).toBe(1060);
    expect(frameAt(frames, 5000)).toBeNull();
    expect(frameAt([], 1000)).toBeNull();
  });
});

describe('isLevelUp', () => {
  it('celebrates only a rise', () => {
    expect(isLevelUp('passenger', 'regular')).toBe(true);
    expect(isLevelUp(null, 'regular')).toBe(false);
    expect(isLevelUp('landmark', 'regular')).toBe(false);
    expect(isLevelUp('regular', 'regular')).toBe(false);
  });
});

describe('parseBirthDate', () => {
  it('accepts real dates only', () => {
    expect(parseBirthDate('24/05/1998')).toBe('1998-05-24');
    expect(parseBirthDate('31/02/1998')).toBeNull();
    expect(parseBirthDate('1998-05-24')).toBeNull();
    expect(parseBirthDate('01/01/2999')).toBeNull();
  });
});

describe('name', () => {
  it('is the same in the web manifest, a static file', () => {
    expect([manifest.name, manifest.short_name]).toEqual([APP_NAME, APP_NAME]);
  });
});
