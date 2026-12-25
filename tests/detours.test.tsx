import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { rideThrough } from '@/features/detours/DetourNotices';
import { AnnouncedRow, DetourRow } from '@/features/detours/DetourRow';
import { detourFeatures, withFeatures } from '@/features/detours/overlay';
import { detourSummary } from '@/features/detours/texts';
import { carriers } from '@/features/carriers';
import { collection, stopFeature } from '@/features/mapScene';
import { network } from '@/features/network';
import { wantedPage } from '@/features/navigation';
import { strings } from '@/i18n';
import { buildLayers } from '@/map/layers';
import type { Carrier } from '@/models/carrier';
import type { Detour } from '@/models/detour';
import type { Route } from '@/models/route';
import { palettes } from '@/theme/tokens';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), canDismiss: () => false } }));

const SINCE = Date.parse('2026-12-23T13:10:00Z') / 1000;
const NOW = SINCE + 3600;
const route = (id: string, shortName: string, kind: Route['kind'] = 'bus') => ({ id, shortName, kind, type: 3, color: null, longName: 'A - B', carrierId: 'city' }) as Route;
const PATH = '_p~iF~ps|U_ulLnnqC_mqNvxq`@';
const ELSEWHERE = '_ibE_seK_seK_seK';
const way = (routeId: string, state: Detour['state'] = 'active', path = PATH) => ({ state, path, skipped: path, lines: [{ routeId, direction: 0, headsign: 'B' }] });
const stop = (id: string, routeIds: string[]) => ({ id, name: `Stop ${id}`, lat: 50, lon: 5, routeIds });
const detour: Detour = {
  id: 'd1', demo: false, state: 'active', confidence: 'high', since: SINCE, lastSeen: NOW, ended: null, vehicles: 5, bounds: [4, 50, 5, 51],
  ways: [way('r4'), way('r10', 'active', ELSEWHERE)], stops: [stop('S', ['r4']), stop('T', ['r10'])], notices: [],
};
const kinds = (features: { properties: Record<string, unknown> | null }[]) => features.map(({ properties }) => properties?.kind);

beforeEach(() => {
  const items = [route('r10', '10'), route('r4', '4')];
  network.set({ items, byId: new Map(items.map((item) => [item.id, item])) });
  carriers.set({ byId: new Map([['city', { id: 'city', shortName: 'CITY' } as Carrier]]) });
});

describe('detours on the map', () => {
  it('draws the part left out under the path, then the sign', () => {
    const { lines, stops } = detourFeatures([detour]);
    expect(kinds(lines)).toEqual(['detour-skipped', 'detour-skipped', 'detour-path', 'detour-path', 'detour-sign']);
    expect(stops.map(({ properties }) => properties?.state)).toEqual(['doubtful', 'doubtful']);
  });
  it('draws a road shared by both directions once, and marks no stop once it is ending', () => {
    expect(kinds(detourFeatures([{ ...detour, ways: [way('r4'), way('r10')] }]).lines)).toEqual(['detour-skipped', 'detour-path', 'detour-sign']);
    expect(detourFeatures([{ ...detour, state: 'ending' }]).stops).toEqual([]);
  });
  it('keeps to one line on its page', () => {
    const { lines, stops } = detourFeatures([detour], 'r4');
    expect(kinds(lines)).toEqual(['detour-skipped', 'detour-path', 'detour-sign']);
    expect(stops.map(({ properties }) => properties?.id)).toEqual(['S']);
    expect(detourFeatures([detour], 'other').lines).toEqual([]);
  });
  it('disappears once over, and survives a broken path', () => {
    expect(detourFeatures([{ ...detour, state: 'over', ways: [way('r4', 'over')] }])).toEqual({ lines: [], stops: [] });
    expect(() => detourFeatures([{ ...detour, ways: [{ ...way('r4'), path: '' }] }])).not.toThrow();
  });
  it('marks a stop once, and changes nothing without a detour', () => {
    const base = collection([stopFeature(stop('S', [])), stopFeature(stop('U', []))]);
    expect(withFeatures(base, [])).toBe(base);
    expect(withFeatures(base, detourFeatures([detour], 'r4').stops).features.map(({ properties }) => [properties?.id, properties?.state])).toEqual([['U', 'plain'], ['S', 'doubtful']]);
  });
  it('never relies on the colour alone', () => {
    const { lines } = buildLayers(palettes.light, 1);
    const paint = (id: string) => lines.find((layer) => layer.id === id)?.paint as Record<string, unknown>;
    expect(paint('detour-path')['line-dasharray']).toBeTruthy();
    expect(paint('line-core')['line-dasharray']).toBeUndefined();
    expect(lines.some((layer) => layer.id === 'detour-crosses')).toBe(true);
  });
});

describe('detours in words', () => {
  it('says since when and how many, with the day when it was another one', () => {
    expect(detourSummary(detour, NOW)).toBe('Depuis 14:10, 5 bus');
    expect(detourSummary(detour, NOW + 86_400)).toMatch(/23.*14:10/);
    expect(detourSummary({ ...detour, state: 'over', ended: SINCE }, NOW)).toContain('Trajet habituel');
  });
  it('opens its page, and speaks its lines in the order of the numbers', async () => {
    await render(<DetourRow detour={detour} />);
    await fireEvent.press(screen.getByRole('button', { name: /Déviation observée.*les lignes 4 et 10/ }));
    // Through the tabs: from the list, a plain push would stack a second map.
    expect(wantedPage.get().href).toEqual({ pathname: '/detour/[id]', params: { id: 'd1' } });
    expect(router.push).not.toHaveBeenCalled();
  });
  it('names who announces one that nobody observed', async () => {
    const notice = { alertId: 'a', carrierId: 'city', header: 'Omleiding', description: '', url: null, samePlace: false };
    await render(<AnnouncedRow item={{ notice, since: null, routeIds: ['r4'], stops: [] }} />);
    expect(screen.getByText(strings.detour.announcedBy('CITY'))).toBeTruthy();
    expect(screen.getByText('Omleiding')).toBeTruthy();
  });
});

describe('a planned ride', () => {
  const ride = (...ids: string[]) => ({ tripId: 't', stops: ids.map((stopId) => ({ stopId, name: stopId, lat: 0, lon: 0, scheduled: 0 })) });
  const passing = [{ ...detour, passages: [{ tripId: 't', afterStopId: 'B', beforeStopId: 'D', missedStopIds: ['C'] }] }];
  it('warns about a stop that is missed, and about a longer way', () => {
    expect(rideThrough(ride('A', 'B', 'C'), passing)?.missed).toEqual(['C']);
    expect(rideThrough(ride('A', 'B', 'C', 'D'), passing)?.missed).toEqual([]);
  });
  it('says nothing about a ride beside the detour, or of another trip', () => {
    expect(rideThrough(ride('A', 'B'), passing)).toBeNull();
    expect(rideThrough(ride('D', 'E'), passing)).toBeNull();
    expect(rideThrough({ ...ride('B', 'C'), tripId: 'u' }, passing)).toBeNull();
  });
});
