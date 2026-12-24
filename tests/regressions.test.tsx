/** One test for each defect proven by the test campaign of December 2026 (docs/testing-report.md). */
import { act, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { encodeHistory } from '../tools/mock/frames';
import { ApiError, NetworkError, connectivity, request } from '@/api/client';
import { api } from '@/api';
import { signIn, signOut } from '@/api/session';
import { liveStatus, mapDriver } from '@/features/mapDriver';
import { pastPlayer, pastState } from '@/features/past';
import { NearbyStops, useNearbyStops } from '@/features/stops/NearbyStops';
import { strings } from '@/i18n';
import { syncServiceClock, useServiceNow } from '@/lib/clock';
import type { Bbox } from '@/lib/geo';
import { bboxAround, bboxContains, coarseBbox, formatBbox } from '@/lib/geo';
import { parseHandle } from '@/lib/network';
import { useResource } from '@/api/resource';
import { formatDate, formatDay } from '@/lib/time';
import { sightTest } from '@/lib/visibleArea';
import type { LiveFrame, VehicleRecord } from '@/live/frame';
import { VehicleTracks, slideOf } from '@/live/tracks';
import { ErrorNotice } from '@/ui/States';

jest.mock('@/lib/secureToken', () => jest.requireActual('@/lib/secureToken.web'));

const vehicle = (handle: number, lat: number, lon: number, positionTime = 1000): VehicleRecord => ({
  handle, lat, lon, positionTime, routeIndex: 0, bearing: null, speedKmh: null, delay: 0, crowding: 0, atStop: false, stale: false, estimated: false, body: 'unknown',
}) as VehicleRecord;
const frame = (feedTime: number, vehicles: VehicleRecord[]): LiveFrame => ({ kind: 'snapshot', feedTime, vehicles, removed: [] }) as unknown as LiveFrame;
const flush = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('vehicles in sight', () => {
  const view: Bbox = [4, 50, 5, 51];
  it('leaves out what the sheet and the card hide', () => {
    const inSight = sightTest(view, { width: 400, height: 800, rects: [{ left: 0, right: 400, top: 400, bottom: 800 }, { left: 0, right: 200, top: 0, bottom: 100 }] });
    expect(inSight(50.75, 4.75)).toBe(true);
    expect(inSight(50.25, 4.5)).toBe(false);
    expect(inSight(50.95, 4.2)).toBe(false);
    expect(inSight(50.95, 4.8)).toBe(true);
    expect(inSight(52, 4.8)).toBe(false);
  });

  it('is what the status card counts', () => {
    mapDriver.setView(view, 9);
    mapDriver.showPast(frame(1000, [vehicle(1, 50.8, 4.5), vehicle(2, 50.2, 4.5)]));
    expect(liveStatus.get().visible).toBe(2);
    mapDriver.setSize(400, 800);
    mapDriver.setCover('sheet', { left: 0, right: 400, top: 400, bottom: 800 });
    expect(liveStatus.get().visible).toBe(1);
    mapDriver.setCover('sheet', null);
    expect(liveStatus.get().visible).toBe(2);
    mapDriver.showPast(null, false);
  });
});

describe('honest words', () => {
  it('calls vehicles live only for a live feed', () => {
    expect(strings.map.counter(3, true)).toContain('direct');
    expect(strings.map.counter(3, false)).not.toContain('direct');
    for (const text of [strings.past.back, strings.network.title, strings.profile.data, strings.map.openNetwork]) expect(text).not.toContain('direct');
  });
  it('writes the first day of a month and a one-day period the French way', () => {
    expect(formatDate(Date.UTC(2027, 1, 1, 12) / 1000)).toBe('1er février 2027');
    expect(formatDay(Date.UTC(2027, 1, 1, 12) / 1000)).toBe('lundi 1er février');
    expect(formatDate(Date.UTC(2027, 1, 11, 12) / 1000)).toBe('11 février 2027');
    expect(strings.alerts.period('23 mai', '23 mai')).toBe('Le 23 mai');
  });
});

describe('service clock', () => {
  it('corrects the ages on screen as soon as the server gave its time', async () => {
    const Clock = () => <Text>{String(useServiceNow(60_000))}</Text>;
    await render(<Clock />);
    const server = Math.floor(Date.now() / 1000) - 5000;
    await act(async () => syncServiceClock(server));
    expect(Math.abs(Number(screen.getByText(/^\d+$/).props.children) - server)).toBeLessThanOrEqual(1);
    await act(async () => syncServiceClock(Math.floor(Date.now() / 1000)));
  });
});

describe('time travel', () => {
  const bytes = (time: number) => encodeHistory([frame(time, [])]);

  it('opens on the first recorded moment when the range starts before it', async () => {
    jest.spyOn(api, 'historyRange').mockResolvedValue({ from: 6000, to: 7300, stepSeconds: 15 });
    jest.spyOn(api, 'history').mockImplementation(async (from) => (from >= 6600 ? bytes(6900) : new ArrayBuffer(0)));
    await pastPlayer.open(null, null, null);
    await flush();
    expect(pastState.get()).toMatchObject({ at: 6900, gap: false, loading: false });
    pastPlayer.close();
  });

  it('keeps a time that was asked for, even without data', async () => {
    jest.spyOn(api, 'historyRange').mockResolvedValue({ from: 6000, to: 7300, stepSeconds: 15 });
    jest.spyOn(api, 'history').mockResolvedValue(new ArrayBuffer(0));
    jest.useFakeTimers();
    await pastPlayer.open(null, null, 6100);
    jest.advanceTimersByTime(300);
    await flush();
    expect(pastState.get()).toMatchObject({ at: 6100, gap: true });
    pastPlayer.close();
  });

  it('asks for one block when the finger crosses a whole day', async () => {
    jest.useFakeTimers();
    jest.spyOn(api, 'historyRange').mockResolvedValue({ from: 0, to: 86_400, stepSeconds: 15 });
    const history = jest.spyOn(api, 'history').mockResolvedValue(new ArrayBuffer(0));
    await pastPlayer.open(null, null, 100);
    jest.advanceTimersByTime(300);
    await flush();
    history.mockClear();
    for (let at = 1000; at < 80_000; at += 700) {
      pastPlayer.seek(at);
      jest.advanceTimersByTime(20);
    }
    jest.advanceTimersByTime(300);
    expect(history).toHaveBeenCalledTimes(1);
    pastPlayer.close();
  });
});

describe('position of the user', () => {
  it('never reaches an address: neighbours ask for the same area', () => {
    const area = bboxAround({ lat: 50.64123, lon: 5.57189 }, 800);
    expect(formatBbox(area)).toBe(formatBbox(bboxAround({ lat: 50.64163, lon: 5.57239 }, 800)));
    expect(formatBbox(area)).toMatch(/^(-?\d+(\.\d{1,2})?,?){4}$/);
    expect(bboxContains(coarseBbox(area), area)).toBe(true);
    expect(coarseBbox([5.57, 50.64, 5.58, 50.65])).toEqual([5.57, 50.64, 5.58, 50.65]);
  });

  it('still lists only the stops within 800 m', async () => {
    const center = { lat: 50.64, lon: 5.57 };
    const stop = (id: string, lat: number) => ({ id, name: id, lat, lon: 5.57 });
    jest.spyOn(api, 'stops').mockResolvedValue({ items: [stop('far', 50.65), stop('near', 50.642)] as never, truncated: false });
    const Stops = () => <Text>{useNearbyStops(center, 5).items?.map(({ id }) => id).join() ?? 'loading'}</Text>;
    await render(<Stops />);
    expect(await screen.findByText('near')).toBeTruthy();
  });
  it('says why a stop has no departures when the server refuses them', async () => {
    const stop = { id: 'limited', name: 'Limited', lat: 50.64, lon: 5.57, carrierId: 'city', kinds: ['bus'] };
    jest.spyOn(api, 'stops').mockResolvedValue({ items: [stop] as never, truncated: false });
    jest.spyOn(api, 'departures').mockRejectedValue(new ApiError(429, 'rate_limited', '', 24));
    await render(<NearbyStops center={{ lat: 50.64, lon: 5.57 }} limit={5} onStop={() => {}} />);
    expect(await screen.findByText(strings.errors.tooMany(24))).toBeTruthy();
  });
});

describe('addresses from outside', () => {
  it('refuses a handle the server never gave', () => {
    for (const text of ['abc', '', '-1', '1.5', '1e3', '99999999999', '4294967296', undefined]) expect(parseHandle(text)).toBeNull();
    expect(parseHandle('4294967295')).toBe(4_294_967_295);
  });
});

describe('following a bus', () => {
  it('gives the camera the same end and the same time left as the bus', () => {
    const tracks = new VehicleTracks();
    tracks.apply(frame(1000, [vehicle(1, 50, 5, 1000)]), 0, true);
    tracks.apply(frame(1020, [vehicle(1, 50.002, 5, 1020)]), 20_000, true);
    tracks.sample(25_000);
    const slide = slideOf(tracks.tracks.get(1)!, 25_000);
    expect(slide.remainingMs).toBe(17_000);
    expect(slide.target.lat).toBe(50.002);
    expect(slide.lat).toBeCloseTo(50 + (0.002 * 5) / 22, 6);
  });
});

describe('requests', () => {
  it('gives up on a body that never ends', async () => {
    jest.useFakeTimers();
    global.fetch = jest.fn(async (_url: string, init: RequestInit) => ({
      ok: true,
      status: 200,
      headers: new Headers(),
      text: () => new Promise((_resolve, reject) => init.signal!.addEventListener('abort', () => reject(new Error('aborted')))),
    })) as unknown as typeof fetch;
    const result = expect(request('/x', { timeoutMs: 1000 })).rejects.toBeInstanceOf(NetworkError);
    await flush();
    jest.advanceTimersByTime(1100);
    await result;
    expect(connectivity.get().offline).toBe(true);
  });

  it('starts again when a page comes back right after its request was cancelled', async () => {
    const started: AbortSignal[] = [];
    const fetcher = (signal: AbortSignal) => {
      started.push(signal);
      // Slow to notice the cancellation, as a real request may be.
      return started.length === 1 ? new Promise<string>(() => {}) : Promise.resolve('fresh');
    };
    const Page = () => <Text>{useResource('race', fetcher).data ?? 'waiting'}</Text>;
    const first = await render(<Page />);
    await first.unmount();
    await act(async () => new Promise((resolve) => setTimeout(resolve, 5)));
    expect(started[0].aborted).toBe(true);
    await render(<Page />);
    expect(await screen.findByText('fresh')).toBeTruthy();
  });

  it('forgets the data of an account at sign-out', async () => {
    const user = { id: 'u', email: 'a@example.test', displayName: 'A', role: 'user', createdAt: 0, termsVersion: 'x', gamification: true };
    global.fetch = jest.fn(async () => new Response(JSON.stringify({ accessToken: 'a', refreshToken: 'r', expiresIn: 900, user }))) as unknown as typeof fetch;
    await signIn('a@example.test', 'not-a-real-password');
    const never = () => new Promise<string>(() => {});
    let answered = false;
    const Page = () => <Text>{useResource('me/progress', () => (answered ? never() : Promise.resolve('private'))).data ?? 'empty'}</Text>;
    await render(<Page />);
    expect(await screen.findByText('private')).toBeTruthy();
    answered = true;
    await act(async () => signOut());
    expect(screen.queryByText('private')).toBeNull();
  });
});

describe('ErrorNotice', () => {
  it('offers no retry for something that does not exist', async () => {
    await render(<ErrorNotice error={new ApiError(404, 'not_found', '')} onRetry={() => {}} />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
