/** Where the map goes when a page is opened from a link, a list or the search. */
import { act, renderHook } from '@testing-library/react-native';
import { DEFAULT_BOUNDS } from '@/config';
import { serverConfig } from '@/features/config';
import { useInitialView } from '@/features/map/useInitialView';
import { useMapCamera } from '@/features/map/useMapCamera';
import { mapDriver } from '@/features/mapDriver';
import type { CameraTarget } from '@/features/mapScene';
import { EMPTY_SCENE, focusMap, registerCamera, scene } from '@/features/mapScene';
import type { LiveMapHandle } from '@/map/types';
import type { Config } from '@/models/config';

const padding = { top: 0, right: 0, bottom: 300, left: 0 };
const area = { width: 390, height: 800 };
const otherBounds = { map: { bounds: [2, 49, 7, 52] } } as unknown as Config;

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  registerCamera(null);
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('a vehicle opened from a link', () => {
  const open = async () => {
    const moveTo = jest.fn();
    const map = { current: { moveTo, camera: () => null } as unknown as LiveMapHandle };
    const spot = { lat: 50.5, lon: 4.5 };
    jest.spyOn(mapDriver, 'motionOf').mockReturnValue({ ...spot, target: spot, remainingMs: 9000 });
    const zoom = jest.spyOn(mapDriver, 'zoom', 'get').mockReturnValue(6);
    await renderHook(() => useMapCamera({ map, ready: true, selected: 7, three: null, padding, reduced: false }));
    return { moveTo, zoom };
  };

  it('asks for a readable zoom again until the map is there, then slides along', async () => {
    const { moveTo, zoom } = await open();
    // The map was still being downloaded: nothing moved.
    await act(async () => jest.advanceTimersByTime(3000));
    expect(moveTo.mock.calls.length).toBeGreaterThan(2);
    for (const [move] of moveTo.mock.calls) expect(move).toMatchObject({ lat: 50.5, lon: 4.5, zoom: 14.5, padding });
    zoom.mockReturnValue(14.5);
    await act(async () => jest.advanceTimersByTime(1000));
    expect(moveTo.mock.lastCall![0]).toMatchObject({ linear: true, durationMs: 9000 });
    expect(moveTo.mock.lastCall![0].zoom).toBeUndefined();
  });

  it('leaves the zoom to the user once it has arrived', async () => {
    const { moveTo, zoom } = await open();
    zoom.mockReturnValue(14.5);
    await act(async () => jest.advanceTimersByTime(1000));
    zoom.mockReturnValue(9);
    moveTo.mockClear();
    await act(async () => jest.advanceTimersByTime(3000));
    expect(moveTo).not.toHaveBeenCalled();
  });
});

describe('the area of the server, known after the first view', () => {
  const openMap = async (before: () => void) => {
    // Each case starts like a new app: the module remembers that a page moved the map.
    const targets: CameraTarget[] = [];
    serverConfig.set({ config: null });
    const { result } = await renderHook(() => useInitialView(area));
    expect(result.current).toEqual({ bbox: DEFAULT_BOUNDS });
    registerCamera((target) => targets.push(target));
    await act(async () => before());
    await act(async () => serverConfig.set({ config: otherBounds }));
    return targets;
  };

  it('is not shown over a selected vehicle', async () => {
    expect(await openMap(() => scene.set({ ...EMPTY_SCENE, selectedVehicle: 7 }))).toEqual([]);
    scene.set(EMPTY_SCENE);
  });
  it('is shown when nothing was asked', async () => {
    expect(await openMap(() => {})).toEqual([{ bbox: [2, 49, 7, 52] }]);
  });
  it('is not shown over the stop of a link', async () => {
    const stop = { lat: 50.8, lon: 4.3, zoom: 16 };
    expect(await openMap(() => focusMap(stop))).toEqual([stop]);
  });
});
