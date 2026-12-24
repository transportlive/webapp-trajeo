/** What the map says of a carrier that is read rarely. */
import { act, renderHook } from '@testing-library/react-native';
import { api } from '@/api';
import { carriers } from '@/features/carriers';
import { serverConfig } from '@/features/config';
import { rarePositions, staleAfter, usePaceWatch, useRareNotice } from '@/features/pace';
import { preferences } from '@/features/preferences';
import { NO_FILTER } from '@/lib/networkFilter';
import type { Carrier } from '@/models/carrier';
import type { CarrierPace, Config } from '@/models/config';

const known = [{ id: 'a', shortName: 'A', kinds: ['bus'] }, { id: 'b', shortName: 'B', kinds: ['tram'] }] as Carrier[];
const paces = (a: number | null, b: number | null): CarrierPace[] => [{ carrierId: 'a', positionsSeconds: a }, { carrierId: 'b', positionsSeconds: b }];
const config = (refresh: CarrierPace[] | undefined, feedMode: Config['feedMode'] = 'live') => ({ serverTime: 1_000, feedMode, refresh }) as Config;

beforeEach(() => carriers.set({ items: known, byId: new Map(known.map((carrier) => [carrier.id, carrier])) }));
afterEach(async () => {
  await act(async () => {
    serverConfig.set({ config: null });
    preferences.set({ mapFilter: NO_FILTER });
  });
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('rare positions', () => {
  it('starts at two minutes, and an unknown pace is not a slow one', () => {
    for (const quick of [paces(1, 15), paces(60, 119), paces(null, null), []]) expect(rarePositions(quick, NO_FILTER, known)).toBeNull();
    expect(rarePositions(paces(120, 15), NO_FILTER, known)).toEqual({ carriers: ['a'], seconds: 120, everywhere: false });
    expect(rarePositions(paces(300, 900), NO_FILTER, known)).toEqual({ carriers: ['a', 'b'], seconds: 900, everywhere: true });
  });
  it('says nothing of a carrier that the map leaves out', () => {
    expect(rarePositions(paces(300, 15), { carriers: ['b'], kinds: [] }, known)).toBeNull();
    expect(rarePositions(paces(300, 15), { carriers: [], kinds: ['tram'] }, known)).toBeNull();
    expect(rarePositions(paces(300, 15), { carriers: ['a'], kinds: [] }, known)?.everywhere).toBe(true);
  });
  it('is written plainly, and never for a recording nor an older server', async () => {
    const { result } = await renderHook(() => useRareNotice());
    const says = async (value: Config) => {
      await act(async () => serverConfig.set({ config: value }));
      return result.current;
    };
    expect(await says(config(paces(300, 15)))).toBe('Positions rares (A)\u00a0: environ toutes les 5 minutes.');
    expect(await says(config(paces(300, 300)))).toBe('Positions rares\u00a0: environ toutes les 5 minutes.');
    expect(await says(config(paces(300, 300), 'replay'))).toBeNull();
    expect(await says(config(undefined))).toBeNull();
  });
});

it('does not call a feed silent between two slow readings', () => {
  expect(staleAfter([])).toBe(120);
  expect(staleAfter(paces(null, null))).toBe(120);
  expect(staleAfter(paces(300, 15))).toBe(120);
  expect(staleAfter(paces(300, 600))).toBe(750);
});

describe('reading the pace again', () => {
  const watch = async (isLooking: boolean, refresh: CarrierPace[] | undefined) => {
    jest.useFakeTimers();
    const ask = jest.spyOn(api, 'config').mockResolvedValue(config(refresh));
    serverConfig.set({ config: config(refresh) });
    const view = await renderHook((looking: boolean) => usePaceWatch(looking), { initialProps: isLooking });
    const after = async (ms: number) => {
      await act(async () => jest.advanceTimersByTimeAsync(ms));
      return ask.mock.calls.length;
    };
    return { view, after };
  };

  it('comes after a minute on the map, then every three minutes, until it is left', async () => {
    const { view, after } = await watch(true, paces(60, 15));
    expect(await after(59_000)).toBe(0);
    expect(await after(1_000)).toBe(1);
    expect(await after(179_000)).toBe(1);
    expect(await after(1_000)).toBe(2);
    await view.rerender(false);
    expect(await after(600_000)).toBe(2);
  });
  it.each([[false, paces(60, 15)], [true, undefined]])('does not happen away from the map (%s), nor on a server without a pace', async (isLooking, refresh) => {
    expect(await (await watch(isLooking, refresh)).after(600_000)).toBe(0);
  });
});
