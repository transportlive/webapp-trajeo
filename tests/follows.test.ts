import { api } from '@/api';
import { ApiError, NetworkError } from '@/api/client';
import { session } from '@/api/session';
import type { User } from '@/models/user';
import type { Follow } from '@/features/follows';
import { DEFAULT_NOTIFY, followSync, follows, markAllForSync, releaseFollows, removeFollow, syncFollows } from '@/features/follows';

const follow = (id: string): Follow => ({ kind: 'route', id, name: id, notify: DEFAULT_NOTIFY, createdAt: 1, dirty: true });
const favorite = (id: string) => ({ kind: 'route' as const, id, notify: DEFAULT_NOTIFY, createdAt: 1 });

let held: string[];
let put: jest.SpyInstance;
const refuse = (refusals: Record<string, Error>) =>
  put.mockImplementation(async (_kind, id: string) => {
    if (refusals[id]) throw refusals[id];
    held.push(id);
    return favorite(id);
  });

beforeEach(async () => {
  await follows.ready;
  held = ['other'];
  put = jest.spyOn(api, 'putFavorite');
  jest.spyOn(api, 'favorites').mockImplementation(async () => ({ items: held.map(favorite) }));
  session.set({ status: 'signedIn', user: null });
  follows.set({ items: [follow('gone'), follow('valid')], removed: [], account: null });
});
afterEach(() => jest.restoreAllMocks());

const signedInAs = (id: string) => session.set({ status: 'signedIn', user: { id } as User });

const ids = () => follows.get().items.map(({ id }) => id);

describe('copy of the follows to the account', () => {
  it('goes on after a line that the timetable no longer has, and keeps it on the device', async () => {
    refuse({ gone: new ApiError(404, 'not_found', '') });
    await syncFollows();
    expect(followSync.get().state).toBe('done');
    expect(ids()).toEqual(['gone', 'valid', 'other']);
    expect(follows.get().items.map(({ unknown = false, dirty }) => [unknown, dirty])).toEqual([[true, false], [false, false], [false, false]]);

    // It is not asked again at each copy, only after a new sign-in: the line may be back.
    put.mockClear();
    await syncFollows();
    expect(put).not.toHaveBeenCalled();
    expect(ids()).toContain('gone');
    refuse({});
    markAllForSync();
    await syncFollows();
    expect(follows.get().items.some(({ unknown }) => unknown)).toBe(false);
  });

  it('copies the others when one is refused, says so, and tries that one again', async () => {
    refuse({ gone: new ApiError(400, 'bad_request', 'too many') });
    await syncFollows();
    expect(followSync.get().state).toBe('failed');
    expect(held).toContain('valid');
    expect(follows.get().items.map(({ id, dirty }) => [id, dirty])).toEqual([['gone', true], ['valid', false], ['other', false]]);
  });

  it('does not hand the follows of one account to the next one on this device', async () => {
    refuse({});
    signedInAs('a');
    await syncFollows();
    expect(ids()).toEqual(['gone', 'valid', 'other']);

    session.set({ status: 'signedOut', user: null });
    removeFollow('route', 'other');
    follows.set(({ items }) => ({ items: [...items, follow('mine')] }));
    held = [];
    put.mockClear();
    const erase = jest.spyOn(api, 'deleteFavorite').mockResolvedValue(undefined);
    signedInAs('b');
    markAllForSync();
    await syncFollows();
    expect(put.mock.calls.map(([, id]) => id)).toEqual(['mine']);
    expect(erase).not.toHaveBeenCalled();
    expect(ids()).toEqual(['mine']);
  });

  it('stops a copy when the account changes meanwhile', async () => {
    signedInAs('a');
    put.mockImplementation(async (_kind, id: string) => {
      signedInAs('b');
      return favorite(id);
    });
    const list = jest.mocked(api.favorites);
    await syncFollows();
    expect(put).toHaveBeenCalledTimes(1);
    expect(list).not.toHaveBeenCalled();
    expect(followSync.get().state).toBe('failed');
  });

  it('gives them back to the device when the account is deleted', async () => {
    refuse({});
    signedInAs('a');
    await syncFollows();
    releaseFollows();
    signedInAs('b');
    markAllForSync();
    await syncFollows();
    expect(ids()).toEqual(['gone', 'valid', 'other']);
  });

  it('keeps on the device what the account has no room for, and says why', async () => {
    refuse({ gone: new ApiError(409, 'conflict', '') });
    await syncFollows();
    expect(followSync.get().state).toBe('full');
    expect(follows.get().items.map(({ id, dirty }) => [id, dirty])).toEqual([['gone', true], ['valid', false], ['other', false]]);
  });

  it.each([new NetworkError('offline'), new ApiError(401, 'unauthorized', ''), new ApiError(429, 'too_many_requests', ''), new ApiError(503, 'unavailable', '')])(
    'stops at %p, which says nothing about the line',
    async (error) => {
      refuse({ gone: error });
      await syncFollows();
      expect(put).toHaveBeenCalledTimes(1);
      expect(followSync.get().state).toBe('failed');
      expect(follows.get().items.every(({ dirty }) => dirty)).toBe(true);
    },
  );
});
