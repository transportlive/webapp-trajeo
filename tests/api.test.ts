import { api } from '@/api';
import { ApiError, NetworkError, connectivity, request } from '@/api/client';
import { loadRoutes, network } from '@/features/network';
import { strings } from '@/i18n';
import { errorText } from '@/ui/States';

describe('older or empty server', () => {
  it('gives an empty range when nothing was recorded yet', async () => {
    global.fetch = jest.fn(async () => new Response(JSON.stringify({ from: null, to: null, stepSeconds: 30 }))) as unknown as typeof fetch;
    expect(await api.historyRange()).toEqual({ from: 0, to: 0, stepSeconds: 30 });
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

describe('connection of the phone', () => {
  const ok = () => new Response('{}');
  /** Answers after a while, or never when the request is given up first. */
  const slow = (init: RequestInit) => new Promise<Response>((_resolve, reject) => init.signal!.addEventListener('abort', () => reject(new Error('aborted'))));
  beforeEach(() => {
    jest.useFakeTimers();
    global.fetch = jest.fn(async (url: string, init: RequestInit) => (url.endsWith('/slow') ? slow(init) : ok())) as unknown as typeof fetch;
  });
  afterEach(() => jest.useRealTimers());

  it('is not said to be lost for one slow answer while others come', async () => {
    await request('/fast');
    const result = expect(request('/slow')).rejects.toBeInstanceOf(NetworkError);
    await jest.advanceTimersByTimeAsync(5_000);
    await request('/fast');
    await jest.advanceTimersByTimeAsync(8_000);
    await result;
    expect(connectivity.get().offline).toBe(false);
  });

  it('is said to be lost when nothing else came meanwhile', async () => {
    await request('/fast');
    const result = expect(request('/slow')).rejects.toBeInstanceOf(NetworkError);
    await jest.advanceTimersByTimeAsync(13_000);
    await result;
    expect(connectivity.get().offline).toBe(true);
  });
});

it('says which list is full, and stays general when it is not known', () => {
  const full = new ApiError(409, 'conflict', '');
  expect(errorText(full, strings.zone.full)).toBe(strings.zone.full);
  expect(errorText(full)).toBe(strings.errors.byCode.conflict);
  expect(errorText(new ApiError(404, 'not_found', ''), strings.zone.full)).toBe(strings.errors.byCode.not_found);
});
