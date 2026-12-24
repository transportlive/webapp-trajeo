import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '@/api';
import { ApiError, NetworkError } from '@/api/client';
import { restoreSession, session, signIn } from '@/api/session';
import type { Itinerary, PlanLeg } from '@/models/itinerary';
import type { Route } from '@/models/route';
import { DEFAULT_NOTIFY, describeDays, follows, removeFollow, saveFollow, syncFollows } from '@/features/follows';
import { searchRoutes } from '@/features/network';
import { distinction, tightestTransfer } from '@/features/TripResults';
import { secureToken } from '@/lib/secureToken';
import { createPersistedStore, createStore } from '@/lib/store';

jest.mock('@/lib/secureToken', () => {
  let token: string | null = null;
  return { secureToken: { read: async () => token, write: async (value: string) => void (token = value), clear: async () => void (token = null) } };
});

interface Call {
  method: string;
  path: string;
  body: unknown;
  authorization?: string;
}
let calls: Call[] = [];
let answer: (call: Call) => { status?: number; json?: unknown };

const user = { id: 'u', email: 'a@example.test', displayName: 'A', role: 'user', createdAt: 0, termsVersion: 'x', gamification: true };
let issued = 0;
const newSession = () => ({ accessToken: `access-${++issued}`, refreshToken: `refresh-${issued}`, expiresIn: 900, user });

beforeEach(() => {
  calls = [];
  global.fetch = jest.fn(async (url: string, init: RequestInit) => {
    const headers = init.headers as Record<string, string>;
    const call = { method: init.method!, path: new URL(url).pathname, body: init.body ? JSON.parse(init.body as string) : undefined, authorization: headers.Authorization };
    calls.push(call);
    const { status = 200, json } = answer(call);
    return new Response(status === 204 ? null : JSON.stringify(json), { status });
  }) as unknown as typeof fetch;
});

describe('store', () => {
  it('tells listeners about real changes only', () => {
    const store = createStore({ a: 1 });
    const listener = jest.fn();
    store.subscribe(listener);
    store.set({ a: 1 });
    expect(listener).not.toHaveBeenCalled();
    store.set({ a: 2 });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('restores stored values without losing an early change', async () => {
    await AsyncStorage.setItem('t', JSON.stringify({ a: 5, b: 5 }));
    const store = createPersistedStore('t', { a: 0, b: 0 });
    store.set({ a: 9 });
    await store.ready;
    expect(store.get()).toEqual({ a: 9, b: 5 });
    expect(JSON.parse((await AsyncStorage.getItem('t'))!)).toEqual({ a: 9, b: 5 });
  });
});

describe('session', () => {
  it('renews once for concurrent requests, as a refresh token works once', async () => {
    answer = ({ path, authorization }) => {
      if (path.startsWith('/v1/auth/')) return { json: newSession() };
      return authorization === 'Bearer access-1' ? { status: 401, json: { error: { code: 'unauthorized', message: '' } } } : { json: user };
    };
    await signIn('a@example.test', 'not-a-real-password');
    await Promise.all([api.me(), api.me(), api.me()]);
    expect(calls.filter((call) => call.path === '/v1/auth/refresh')).toHaveLength(1);
  });

  it('survives a network failure but not a refusal', async () => {
    await secureToken.write('kept');
    answer = () => {
      throw new Error('offline');
    };
    await restoreSession();
    expect(await secureToken.read()).toBe('kept');
    answer = () => ({ status: 401, json: { error: { code: 'unauthorized', message: '' } } });
    await restoreSession();
    expect(await secureToken.read()).toBeNull();
    expect(session.get().status).toBe('signedOut');
  });

  it('separates refusals from missing answers', async () => {
    answer = () => ({ status: 404, json: { error: { code: 'not_found', message: '' } } });
    await expect(api.vehicle(1)).rejects.toMatchObject({ status: 404, code: 'not_found' } satisfies Partial<ApiError>);
    answer = () => {
      throw new Error('offline');
    };
    await expect(api.vehicle(1)).rejects.toBeInstanceOf(NetworkError);
  });
});

describe('follows', () => {
  it('stays on the device without an account, then syncs both ways', async () => {
    const remote = { kind: 'stop', id: 'S1', notify: DEFAULT_NOTIFY, createdAt: 1 };
    const server = new Map<string, unknown>([['stop/S1', remote]]);
    answer = ({ path, method, body }) => {
      if (path === '/v1/auth/login') return { json: newSession() };
      const key = path.replace('/v1/me/favorites', '').slice(1);
      if (method === 'PUT') server.set(key, { kind: key.split('/')[0], id: key.split('/')[1], createdAt: 2, ...(body as object) });
      if (method === 'DELETE') server.delete(key);
      return method === 'DELETE' ? { status: 204 } : { json: method === 'PUT' ? server.get(key) : { items: [...server.values()] } };
    };
    await follows.ready;
    saveFollow('route', 'R1', 'Line', DEFAULT_NOTIFY);
    await syncFollows();
    expect(calls).toHaveLength(0);

    await signIn('a@example.test', 'not-a-real-password');
    await syncFollows();
    expect([...server.keys()].sort()).toEqual(['route/R1', 'stop/S1']);
    expect(follows.get().items.map((item) => [item.id, item.dirty])).toEqual([['R1', false], ['S1', false]]);

    removeFollow('route', 'R1');
    await syncFollows();
    expect([...server.keys()]).toEqual(['stop/S1']);
    expect(follows.get()).toMatchObject({ removed: [], items: [{ id: 'S1' }] });
  });

  it('describes days', () => {
    expect(describeDays([5, 4, 3, 2, 1])).not.toBe(describeDays([1, 2, 3, 4, 6]));
  });
});

describe('searchRoutes', () => {
  const route = (id: string, shortName: string, longName: string): Route => ({ index: 0, id, shortName, longName, color: null, textColor: null, type: 3 });
  const items = [route('L1', '148', 'Huy - Hannut'), route('N1', '48', 'Ciney - Bonsin'), route('L2', '48', 'Jemeppe - Rocourt'), route('X1', '481', 'Lambermont - Liège')];
  it('puts exact numbers first, followed ones before', () => {
    expect(searchRoutes(items, '48', new Set(['L2'])).map(({ id }) => id)).toEqual(['L2', 'N1', 'X1']);
  });
  it('ignores accents and matches number plus place', () => {
    expect(searchRoutes(items, 'liege', new Set()).map(({ id }) => id)).toEqual(['X1']);
    expect(searchRoutes(items, '48 rocourt', new Set()).map(({ id }) => id)).toEqual(['L2']);
  });
});

describe('itineraries', () => {
  const place = { lat: 0, lon: 0 };
  const leg = (mode: 'walk' | 'bus', departure: number, arrival: number): PlanLeg => ({ mode, from: place, to: place, departure, arrival, stops: [], shape: null });
  const trip = (arrival: number, transfers: number): Itinerary => ({ departure: 0, arrival, transfers, walkMeters: 100, legs: [] });
  it('measures the tightest transfer without the walk', () => {
    expect(tightestTransfer([leg('bus', 0, 100), leg('walk', 100, 160), leg('bus', 400, 500)])).toBe(240);
    expect(tightestTransfer([leg('walk', 0, 50), leg('bus', 60, 100)])).toBeNull();
  });
  it('gives a word only to a result that deserves it alone', () => {
    const items = [trip(100, 1), trip(200, 0)];
    expect(distinction(items, 0)).not.toBeNull();
    expect(distinction(items, 1)).not.toBeNull();
    expect(distinction([trip(100, 0), trip(100, 0)], 1)).toBeNull();
    expect(distinction([trip(100, 0)], 0)).toBeNull();
  });
});
