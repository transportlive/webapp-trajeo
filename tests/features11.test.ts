import { encodeHistory } from '../tools/mock/frames';
import { geocode } from '../tools/mock/addresses';
import { readZone, zoneHistory } from '../tools/mock/statistics';
import { api } from '@/api';
import type { DayCount } from '@/models/history';
import type { Widget } from '@/models/widget';
import { changePassword, restoreSession, session, signIn, signOut } from '@/api/session';
import { moveWidget, saveBoard } from '@/features/board';
import { loadRoutes, network } from '@/features/network';
import { mapDriver } from '@/features/mapDriver';
import { pastPlayer } from '@/features/past';
import { erasePlaces, lacksNumber, looksLikeAddress, placeLines, places, rememberPlace, withoutNumbers } from '@/features/places';
import { readPick } from '@/features/picker';
import { radiusToRatio, ratioToRadius, snapRadius } from '@/features/zone';
import { datesBetween, fromWallClock, parseDateTime, wallClock } from '@/lib/brussels';
import { barPath, hatchPath, niceMax, niceMinutes, segments } from '@/lib/chart';
import { secureToken } from '@/lib/secureToken';
import { coverageText, dayMarks, hourMarks, shareMarks } from '@/lib/stats';
import { bboxOfView, groundProjector, tiltedSightTest } from '@/lib/visibleArea';
import { LiveConnection } from '@/live/connection';
import type { LiveFrame, VehicleRecord } from '@/live/frame';
import { VehicleTracks } from '@/live/tracks';
import { UpdatePacer } from '@/map/vehicle3d/pacer';
import { errorText } from '@/ui/States';

jest.mock('@/lib/secureToken', () => {
  let token: string | null = null;
  return { secureToken: { read: async () => token, write: async (value: string) => void (token = value), clear: async () => void (token = null) } };
});

const HOUR = 3600;
const DAY = 86_400;
const at = (iso: string) => Date.parse(iso) / 1000;
const vehicle = (handle: number, lat: number, lon = 5): VehicleRecord => ({
  handle, lat, lon, routeIndex: 0, delay: 0, positionTime: 1000, bearing: 90, speedKmh: null, crowding: 0, atStop: false, stale: false, estimated: false, body: 'unknown',
});
const frame = (feedTime: number, vehicles: VehicleRecord[]): LiveFrame => ({ kind: 'snapshot', feedTime, vehicles, removed: [] });

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('local time', () => {
  it('stays right on the days the clock changes', () => {
    expect(parseDateTime('28/03/2027', '12:00')).toBe(at('2027-03-28T10:00:00Z'));
    expect(parseDateTime('31/10/2027', '12:00')).toBe(at('2027-10-31T11:00:00Z'));
    const instant = at('2026-12-23T21:00:00Z');
    expect(fromWallClock(wallClock(instant))).toBe(instant);
  });
  it('refuses dates and times that do not exist', () => {
    for (const [date, time] of [['31/02/2027', '10:00'], ['1/1/27', '10:00'], ['01/01/2027', '24:00'], ['', '']]) expect(parseDateTime(date, time)).toBeNull();
  });
  it('lists every local date touched, the last one excluded at midnight', () => {
    expect(datesBetween(at('2026-12-22T22:30:00Z'), at('2026-12-23T23:00:00Z'))).toEqual(['2026-12-22', '2026-12-23']);
  });
});

describe('charts', () => {
  it('never shows an hour without recording as an hour without bus', () => {
    const { marks, pick } = hourMarks([{ hour: 7, count: 0 }], false);
    const counts = pick((item) => item.count, 0);
    expect([marks[7].missing, counts[7]]).toEqual([false, 0]);
    expect([marks[8].missing, counts[8]]).toEqual([true, null]);
  });
  it('reads an absent hour as zero when everything was recorded', () => {
    const { marks, pick } = hourMarks<{ hour: number; count: number }>([], true);
    expect(marks.some((mark) => mark.missing)).toBe(false);
    expect(pick((item) => item.count, 0)).toEqual(Array(24).fill(0));
  });
  it('keeps days in order with their gaps', () => {
    const days: DayCount[] = [{ date: '2026-12-21', passages: 8, medianDelay: 60 }];
    const { marks, pick } = dayMarks(days, at('2026-12-20T00:00:00Z'), at('2026-12-22T00:00:00Z'), false);
    expect(marks.map((mark) => mark.missing)).toEqual([true, false, true]);
    expect(pick((item) => item.medianDelay, null)).toEqual([null, 60, null]);
  });
  it('tells a day recorded in part from a whole one and from none', () => {
    const day = (date: string, observedShare?: number) => ({ date, passages: 8, medianDelay: 60, observedShare });
    const { marks, pick } = dayMarks(
      [day('2026-12-18', 0.4), day('2026-12-19', 1), day('2026-12-20', 0), day('2026-12-21')],
      at('2026-12-18T00:00:00Z'),
      at('2026-12-21T12:00:00Z'),
      false,
    );
    expect(marks.map((mark) => mark.partial)).toEqual([0.4, undefined, undefined, undefined]);
    expect(marks.map((mark) => mark.missing)).toEqual([false, false, true, false]);
    expect(pick((item) => item.passages, 0)).toEqual([8, 8, null, 8]);
  });
  it('counts the lost days of a week as not recorded', () => {
    const day = (date: string) => ({ date, passages: 8, onTimeShare: 1, networkOnTimeShare: null, observedShare: 1 });
    const { marks } = shareMarks([day('2026-11-02'), day('2026-11-03')], at('2026-01-01T12:00:00Z'), at('2026-12-20T12:00:00Z'), false);
    expect(marks.filter((mark) => mark.partial !== undefined).map((mark) => mark.partial)).toEqual([2 / 7]);
  });
  it('hatches a stretch without leaving it', () => {
    const numbers = hatchPath(10, 8, 100).match(/[\d.]+ [\d.]+/g)!.map((pair) => pair.split(' ').map(Number));
    expect(numbers.length).toBeGreaterThan(20);
    for (const [x, y] of numbers) expect(x >= 10 && x <= 18 && y >= 0 && y <= 100).toBe(true);
  });
  it('splits the label of an address, and says when its number is unknown', () => {
    const street = { kind: 'street' as const, label: 'Rue de Fernelmont, 5020 Champion', postalCode: '5020', municipality: 'Namur', lat: 0, lon: 0 };
    expect(placeLines(street)).toEqual({ title: 'Rue de Fernelmont', detail: '5020 Champion (Namur)' });
    expect(placeLines({ ...street, kind: 'place', label: '5000 Beez (Namur)', postalCode: '5000' })).toEqual({ title: '5000 Beez (Namur)', detail: '' });
    expect(lacksNumber('rue de fernelmont 999', [street])).toBe(true);
    expect(lacksNumber('rue de fernelmont 5020', [street])).toBe(false);
    expect(lacksNumber('place du 11 novembre', [{ ...street, label: 'Place du 11 Novembre, 5020 Champion' }])).toBe(false);
  });
  it('groups a year by week and weighs each day', () => {
    const day = (date: string, passages: number, onTimeShare: number | null) => ({ date, passages, onTimeShare, networkOnTimeShare: null });
    const { weekly, marks, pick } = shareMarks([day('2026-12-14', 30, 1), day('2026-12-15', 10, 0), day('2026-12-16', 3, null)], at('2026-01-01T12:00:00Z'), at('2026-12-20T12:00:00Z'), false);
    expect(weekly).toBe(true);
    expect(marks.length).toBeLessThanOrEqual(53);
    expect(pick((week) => week.onTimeShare, null).filter((share) => share !== null)).toEqual([0.75]);
  });
  it('never rounds a partial recording up to a whole one', () => {
    expect(coverageText({ from: 0, to: 1, observedShare: 0.994 })).toMatch(/^99/);
    expect(coverageText({ from: 0, to: 1, observedShare: 0 })).toMatch(/Rien n’a été enregistré/);
  });
  it('has round axes, holes in lines, and no bar for zero', () => {
    expect([niceMax(0), niceMax(3), niceMax(41), niceMinutes(400)]).toEqual([1, 5, 50, 600]);
    expect(segments([1, 2, null, 3])).toEqual([[0, 1], [3]]);
    expect(barPath(0, 100, 100, 8)).toBe('');
  });
});

describe('zone', () => {
  it('keeps the radius round and inside its limits', () => {
    expect([snapRadius(20), snapRadius(637), snapRadius(1240), snapRadius(9000)]).toEqual([250, 750, 1250, 5000]);
    for (const radius of [250, 500, 1500, 5000]) expect(ratioToRadius(radiusToRatio(radius))).toBe(radius);
  });
});

describe('places', () => {
  it('keeps six recent ones, the last first, and erases everything at once', () => {
    for (let i = 0; i < 8; i++) rememberPlace({ name: `P${i}`, lat: 50 + i, lon: 5 });
    rememberPlace({ name: 'P5', lat: 55, lon: 5 });
    expect(places.get().recent.map((place) => place.name)).toEqual(['P5', 'P7', 'P6', 'P4', 'P3', 'P2']);
    places.set({ home: { name: 'H', lat: 50, lon: 5 } });
    erasePlaces();
    expect(places.get()).toMatchObject({ home: null, work: null, recent: [] });
  });
  it('knows what may be an address, and never sends it in a URL', () => {
    for (const text of ['rue de fer', 'Rue de Fer 12 namur', '12 rue de fer', 'grand place 3', 'av. reine astrid', 'Hauptstraße 5', 'fer 12b']) expect([text, looksLikeAddress(text)]).toEqual([text, true]);
    for (const text of ['gare', 'liège guillemins', '71', '54R', 'namur', 'placet']) expect([text, looksLikeAddress(text)]).toEqual([text, false]);
    expect(withoutNumbers('rue de fer 12b, namur')).toBe('rue de fer namur');
  });
  it('accepts only the known questions from an address', () => {
    expect([readPick('from'), readPick('hack'), readPick(['from'])]).toEqual(['from', undefined, undefined]);
  });
});

describe('dashboard', () => {
  const widgets = ['a', 'b', 'c'].map((id): Widget => ({ id, type: 'disruptions', params: {} }));
  it('moves a block by one place, and not past the ends', () => {
    expect(moveWidget(widgets, 'c', -1).map(({ id }) => id)).toEqual(['a', 'c', 'b']);
    expect(moveWidget(widgets, 'a', -1)).toBe(widgets);
    expect(moveWidget(widgets, 'none', 1)).toBe(widgets);
  });
  it('sends quick changes one after the other, even after a failure', async () => {
    const order: string[] = [];
    jest.spyOn(api, 'putDashboard').mockImplementation(async (sent) => {
      order.push(`start ${sent.length}`);
      await new Promise((resolve) => setTimeout(resolve, 5));
      order.push(`end ${sent.length}`);
      if (sent.length === 1) throw new Error('refused');
      return { widgets: sent };
    });
    await Promise.all([saveBoard(widgets.slice(0, 1)).catch(() => {}), saveBoard(widgets)]);
    expect(order).toEqual(['start 1', 'end 1', 'start 3', 'end 3']);
  });
});

describe('tilted map', () => {
  const view = { center: { lat: 50.5, lon: 4.9 }, zoom: 16, bearing: 0, pitch: 0, height: 800, anchor: { x: 200, y: 400 } };
  it('agrees with the flat map when it lies flat', () => {
    const [west, , , north] = bboxOfView(view.center, view.zoom, 400, 800);
    const corner = groundProjector(view)(north, west)!;
    expect(corner.x).toBeCloseTo(0, 3);
    expect(corner.y).toBeCloseTo(0, 3);
  });
  it('brings the far side closer, and never shows what is behind the camera', () => {
    const north = groundProjector({ ...view, pitch: 60 })(50.503, 4.9)!;
    expect(north.y).toBeGreaterThan(groundProjector(view)(50.503, 4.9)!.y);
    expect(groundProjector({ ...view, pitch: 60 })(50.4, 4.9)).toBeNull();
    const inSight = tiltedSightTest({ ...view, pitch: 60 }, { width: 400, height: 800, rects: [{ left: 0, right: 400, top: 390, bottom: 800 }] });
    expect([inSight(50.5, 4.9), inSight(50.503, 4.9)]).toEqual([false, true]);
  });
});

describe('pace of the 3D view', () => {
  it('slows down on slow images and comes back by small steps', () => {
    const pacer = new UpdatePacer();
    const run = (ms: number, count: number) => Array.from({ length: count }).forEach(() => pacer.frame(ms));
    run(16, 200);
    expect(pacer.interval(100)).toBe(100);
    run(50, 100);
    const slow = pacer.interval(100);
    expect(slow).toBe(500);
    run(5000, 100);
    expect(pacer.interval(100)).toBe(slow);
    run(16, 3000);
    expect(pacer.interval(100)).toBe(100);
  });
});

describe('recorded positions', () => {
  const from = frame(1000, [vehicle(1, 50), vehicle(2, 50.1), vehicle(3, 50.2)]);
  const to = frame(1030, [vehicle(1, 50.003), vehicle(2, 50.5)]);
  it('are joined at the pace of the film, on a straight line', () => {
    const tracks = new VehicleTracks();
    tracks.addShapes(0, [[[5, 50], [5.001, 50.0015], [5, 50.003]]]);
    tracks.replay(from, to, 1010, 0, 10);
    const track = tracks.tracks.get(1)!;
    expect(track.lat).toBeCloseTo(50.001, 6);
    // 20 s are left, played ten times faster.
    tracks.sample(1000);
    expect(track.lat).toBeCloseTo(50.002, 6);
    expect([track.lon, track.along]).toEqual([5, null]);
    tracks.sample(2001);
    expect(tracks.animating).toBe(false);
  });
  it('stand still when paused, and never cross a gap or an impossible distance', () => {
    const tracks = new VehicleTracks();
    tracks.replay(from, to, 1015, 0, null);
    expect(tracks.animating).toBe(false);
    expect(tracks.tracks.get(1)!.lat).toBeCloseTo(50.0015, 6);
    expect([tracks.tracks.get(2)!.lat, tracks.tracks.get(3)!.lat]).toEqual([50.1, 50.2]);
    tracks.replay(from, { ...to, feedTime: 1600 }, 1300, 0, 1);
    expect(tracks.tracks.get(1)!.lat).toBe(50);
  });
  it('change their sign between two frames', () => {
    const tracks = new VehicleTracks();
    tracks.replay(from, to, 1000, 0, null);
    const before = tracks.tracks.get(1)!.revision;
    tracks.replay(to, null, 1030, 0, null);
    expect(tracks.tracks.get(1)!.revision).toBeGreaterThan(before);
  });
  it('are asked with one frame of the next block', async () => {
    jest.spyOn(api, 'historyRange').mockResolvedValue({ from: 0, to: 9000, stepSeconds: 30 });
    const history = jest.spyOn(api, 'history').mockResolvedValue(encodeHistory([from, to]) as unknown as ArrayBuffer);
    const replay = jest.spyOn(mapDriver, 'replay');
    jest.useFakeTimers();
    await pastPlayer.open(null, null, 1015);
    jest.advanceTimersByTime(300);
    await jest.advanceTimersByTimeAsync(0);
    expect(history.mock.calls[0].slice(0, 2)).toEqual([600, 1230]);
    expect(replay.mock.lastCall!.slice(2)).toEqual([1015, null]);
    pastPlayer.close();
  });
});

describe('connection refused for going too fast', () => {
  it('waits longer than after a plain cut', () => {
    jest.useFakeTimers();
    const sockets: { onclose: ((event: { code: number }) => void) | null; close: () => void }[] = [];
    const createSocket = () => {
      sockets.push({ onclose: null, close: () => {} });
      return sockets[sockets.length - 1] as unknown as WebSocket;
    };
    const connection = new LiveConnection({ url: 'ws://x', onFrame: jest.fn(), onState: jest.fn(), random: () => 1, createSocket });
    connection.start();
    sockets[0].onclose!({ code: 1006 });
    jest.advanceTimersByTime(1_100);
    expect(sockets).toHaveLength(2);
    sockets[1].onclose!({ code: 1008 });
    jest.advanceTimersByTime(14_000);
    expect(sockets).toHaveLength(2);
    jest.advanceTimersByTime(4_000);
    expect(sockets).toHaveLength(3);
    connection.stop();
  });
});

describe('account', () => {
  const user = { id: 'u', email: 'a@example.test', displayName: 'A', role: 'user', createdAt: 0, termsVersion: 'x', gamification: true };
  const newSession = (name: string) => ({ accessToken: `access-${name}`, refreshToken: `refresh-${name}`, expiresIn: 900, user });
  let calls: { path: string; method: string; headers: Record<string, string>; body: unknown }[] = [];
  let answer: (path: string, method: string, authorization?: string) => { status?: number; json?: unknown } | Promise<{ status?: number; json?: unknown }>;
  beforeEach(() => {
    calls = [];
    global.fetch = jest.fn(async (url: string, init: RequestInit) => {
      const path = new URL(url).pathname;
      const headers = init.headers as Record<string, string>;
      calls.push({ path, method: init.method!, headers, body: init.body ? JSON.parse(init.body as string) : undefined });
      const { status = 200, json } = await answer(path, init.method!, headers.Authorization);
      return new Response(status === 204 ? null : JSON.stringify(json), { status });
    }) as unknown as typeof fetch;
  });
  afterEach(() => signOut());
  const refused = (status: number, code: string) => ({ status, json: { error: { code, message: '' } } });

  it('keeps the session given with a new password, without signing in again', async () => {
    answer = (path) => ({ json: path === '/v1/me' ? { ...user, session: newSession('new') } : newSession('old') });
    await signIn('a@example.test', 'not-a-real-password');
    expect(calls[0].headers['X-Device-Id']).toMatch(/^[0-9a-f-]{36}$/);
    await changePassword('not-a-real-password', 'nor-is-this-one');
    expect(await secureToken.read()).toBe('refresh-new');
    expect(calls.filter(({ path }) => path === '/v1/auth/login')).toHaveLength(1);
    await api.me();
    expect(calls[calls.length - 1].headers.Authorization).toBe('Bearer access-new');
  });

  it('survives a refresh of the old session that ends after the password change', async () => {
    let refuse = (_: unknown) => {};
    answer = (path, method) => {
      if (path === '/v1/auth/refresh') return new Promise((resolve) => (refuse = () => resolve(refused(401, 'unauthorized'))));
      return { json: method === 'PATCH' ? { ...user, session: newSession('new') } : newSession('old') };
    };
    await signIn('a@example.test', 'not-a-real-password');
    const late = restoreSession();
    while (!calls.some(({ path }) => path === '/v1/auth/refresh')) await new Promise((resolve) => setTimeout(resolve, 1));
    await changePassword('not-a-real-password', 'nor-is-this-one');
    refuse(null);
    await late;
    expect(session.get().status).toBe('signedIn');
    expect(await secureToken.read()).toBe('refresh-new');
  });

  it('is deleted with its password, and a wrong one does not end the session', async () => {
    answer = (_, method) => (method === 'DELETE' ? refused(403, 'invalid_credentials') : { json: newSession('old') });
    await signIn('a@example.test', 'not-a-real-password');
    await expect(api.deleteMe('wrong')).rejects.toMatchObject({ status: 403, code: 'invalid_credentials' });
    expect(calls[calls.length - 1]).toMatchObject({ method: 'DELETE', body: { currentPassword: 'wrong' } });
    expect(calls.some(({ path }) => path === '/v1/auth/refresh')).toBe(false);
    expect(session.get().status).toBe('signedIn');
  });
});

describe('older or empty server', () => {
  it('gives an empty range when nothing was recorded yet', async () => {
    global.fetch = jest.fn(async () => new Response(JSON.stringify({ from: null, to: null, stepSeconds: 30 }))) as unknown as typeof fetch;
    expect(await api.historyRange()).toEqual({ from: 0, to: 0, stepSeconds: 30 });
  });
});

describe('development server', () => {
  const now = at('2026-12-23T12:00:00Z');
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

describe('the final contract', () => {
  const reply = (body: unknown, headers: Record<string, string> = {}, status = 200) =>
    ({ ok: status < 400, status, statusText: '', headers: new Headers(headers), json: async () => body, text: async () => JSON.stringify(body) }) as unknown as Response;
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  it('takes a new list of routes when only its tag changed', async () => {
    const list = (kind?: string) => ({ version: 'v1', items: [{ index: 0, id: 'r', shortName: '1', longName: 'A', color: null, textColor: null, type: 3, kind }] });
    global.fetch = jest.fn(async () => reply(list(), { ETag: '"a"' })) as typeof fetch;
    await loadRoutes();
    expect(network.get().byId.get('r')?.kind).toBeUndefined();
    global.fetch = jest.fn(async () => reply(list('bus'), { ETag: '"b"' })) as typeof fetch;
    await loadRoutes();
    expect(network.get().byId.get('r')?.kind).toBe('bus');
    const kept = network.get();
    await loadRoutes();
    expect(network.get()).toBe(kept);
  });

  it('says how long to wait when the server is busy', async () => {
    const busy = { error: { code: 'unavailable', message: 'busy' } };
    global.fetch = jest.fn(async () => reply(busy, { 'Retry-After': '5' }, 503)) as typeof fetch;
    const error = await api.stats().catch((caught: unknown) => caught);
    expect(error).toMatchObject({ status: 503, retryAfter: 5 });
    expect(errorText(error)).toMatch(/dans 5 secondes/);
  });
});
