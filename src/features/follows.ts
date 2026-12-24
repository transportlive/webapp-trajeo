import { api } from '@/api';
import { ApiError, isFull } from '@/api/client';
import { session } from '@/api/session';
import type { FollowKind, Notify } from '@/models/favorite';
import { createPersistedStore, createStore, useStore } from '@/lib/store';
import { strings } from '@/i18n';

export interface Follow {
  kind: FollowKind;
  id: string;
  /** Shown before the network answers. */
  name: string;
  notify: Notify;
  createdAt: number;
  /** Changed on this device since the last copy to the account. */
  dirty: boolean;
  /** The server does not know this line or stop any more: it stays on this device, without notifications. */
  unknown?: boolean;
  /** The account it was copied to, or changed for. */
  owner?: string;
}

export const DEFAULT_NOTIFY: Notify = { alerts: true, delayMinutes: 10, days: [1, 2, 3, 4, 5], from: null, to: null };

export const followKey = (kind: FollowKind, id: string) => `${kind}/${id}`;

/** Kept on the device. The account only holds a copy. */
export const follows = createPersistedStore<{
  items: Follow[];
  removed: string[];
  /** The last account they were copied to. */
  account: string | null;
}>('navibee.follows', { items: [], removed: [], account: null });

const accountId = () => session.get().user?.id;

export const followSync = createStore<{ state: 'idle' | 'running' | 'done' | 'full' | 'failed' }>({ state: 'idle' });

export function useFollow(kind: FollowKind, id: string | undefined) {
  return useStore(follows, (state) => state.items.find((item) => item.kind === kind && item.id === id));
}

export function followedRouteIds(items: Follow[]): Set<string> {
  return new Set(items.filter((item) => item.kind === 'route').map((item) => item.id));
}

export function saveFollow(kind: FollowKind, id: string, name: string, notify: Notify) {
  const key = followKey(kind, id);
  follows.set(({ items, removed }) => {
    const existing = items.find((item) => item.kind === kind && item.id === id);
    const next: Follow = { kind, id, name, notify, createdAt: existing?.createdAt ?? Math.floor(Date.now() / 1000), dirty: true, owner: accountId() ?? existing?.owner };
    return {
      items: existing ? items.map((item) => (item === existing ? next : item)) : [...items, next],
      removed: removed.filter((entry) => entry !== key),
    };
  });
  void syncFollows();
}

export function removeFollow(kind: FollowKind, id: string) {
  const key = followKey(kind, id);
  follows.set(({ items, removed }) => ({
    items: items.filter((item) => item.kind !== kind || item.id !== id),
    removed: removed.includes(key) ? removed : [...removed, key],
  }));
  void syncFollows();
}

let running: Promise<void> | null = null;
let again = false;

/** "Not this one", as opposed to no network, an ended session or a busy server, which stop everything. */
const refusesItem = (error: unknown) => error instanceof ApiError && error.status >= 400 && error.status < 500 && error.status !== 401 && error.status !== 429;

type Outcome = 'done' | 'unknown' | 'full' | 'refused';

async function send(change: Promise<unknown>): Promise<Outcome> {
  try {
    await change;
    return 'done';
  } catch (error) {
    if (!refusesItem(error)) throw error;
    if (isFull(error)) return 'full';
    return (error as ApiError).status === 404 ? 'unknown' : 'refused';
  }
}

/** Refused changes stay marked, and are tried again at the next copy. */
async function runSync(): Promise<'done' | 'full'> {
  const owner = accountId();
  if (owner && follows.get().account !== owner) {
    follows.set((state) => ({
      items: state.items.filter((item) => !item.owner || item.owner === owner),
      removed: state.account ? [] : state.removed,
      account: owner,
    }));
  }
  // Each request is made for the account signed in at that moment: it must still be this one.
  const checkOwner = () => {
    if (accountId() !== owner) throw new Error('the account changed');
  };
  const { items, removed } = follows.get();
  const erased: string[] = [];
  for (const key of removed) {
    checkOwner();
    const [kind, ...rest] = key.split('/');
    if ((await send(api.deleteFavorite(kind as FollowKind, rest.join('/')))) !== 'refused') erased.push(key);
  }
  const outcomes = new Map<Follow, Outcome>();
  for (const item of items) {
    checkOwner();
    if (item.dirty) outcomes.set(item, await send(api.putFavorite(item.kind, item.id, item.notify)));
  }
  checkOwner();
  const remote = await api.favorites();
  checkOwner();
  follows.set((state) => {
    const settled = (item: Follow): Follow => {
      const outcome = outcomes.get(item);
      return outcome === undefined || outcome === 'refused' || outcome === 'full' ? item : { ...item, dirty: false, unknown: outcome === 'unknown', owner };
    };
    const local = new Map(state.items.map((item) => [followKey(item.kind, item.id), settled(item)]));
    const stillRemoved = state.removed.filter((key) => !erased.includes(key));
    for (const favorite of remote.items) {
      const key = followKey(favorite.kind, favorite.id);
      const known = local.get(key);
      if (stillRemoved.includes(key) || known?.dirty) continue;
      local.set(key, { ...favorite, name: known?.name ?? '', dirty: false, owner });
    }
    // Clean items missing from the account were removed on another device.
    const remoteKeys = new Set(remote.items.map((favorite) => followKey(favorite.kind, favorite.id)));
    return {
      items: [...local.entries()].filter(([key, item]) => item.dirty || item.unknown || remoteKeys.has(key)).map(([, item]) => item),
      removed: stillRemoved,
    };
  });
  const results = new Set(outcomes.values());
  if (erased.length < removed.length || results.has('refused')) throw new Error('some follows were refused');
  return results.has('full') ? 'full' : 'done';
}

/** Copies follows to the account and back. Does nothing without an account. */
export function syncFollows(): Promise<void> {
  if (session.get().status !== 'signedIn') return Promise.resolve();
  if (running) {
    again = true;
    return running;
  }
  followSync.set({ state: 'running' });
  running = follows.ready
    .then(runSync)
    .then(
      (state) => followSync.set({ state }),
      () => followSync.set({ state: 'failed' }),
    )
    .finally(() => {
      running = null;
      if (again) {
        again = false;
        void syncFollows();
      }
    });
  return running;
}

/** After the account was deleted, they belong to nobody but this device. */
export function releaseFollows() {
  follows.set(({ items }) => ({ items: items.map((item) => ({ ...item, owner: undefined })), account: null }));
}

/** After a new sign-in everything on the device is offered to the account. */
export function markAllForSync() {
  follows.set(({ items }) => ({ items: items.map((item) => ({ ...item, dirty: true })) }));
}

export function describeDays(days: number[]): string {
  const sorted = [...days].sort((a, b) => a - b);
  if (sorted.length === 0) return strings.days.none;
  if (sorted.length === 7) return strings.days.everyday;
  if (sorted.join() === '1,2,3,4,5') return strings.days.weekdays;
  return sorted.map((day) => strings.days.short[day - 1]).join(', ');
}
