import { createContext, use, useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { ApiError } from './client';
import { patiently } from './retry';
import { inBackground, onAppState } from '@/lib/appActive';

interface Entry {
  data: unknown;
  error: Error | null;
  loading: boolean;
  updatedAt: number;
  /** The server is busy: another try is planned. */
  waiting: boolean;
  /** Before this time only the rider may ask again. */
  quietUntil: number;
  listeners: Set<() => void>;
  controller: AbortController | null;
  snapshot: Snapshot<unknown>;
}

export interface Snapshot<T> {
  data: T | undefined;
  error: Error | null;
  loading: boolean;
  updatedAt: number;
  waiting: boolean;
}

const MAX_IDLE_ENTRIES = 40;
const EMPTY: Snapshot<never> = { data: undefined, error: null, loading: false, updatedAt: 0, waiting: false };
const entries = new Map<string, Entry>();

function entryFor(key: string): Entry {
  let entry = entries.get(key);
  if (!entry) {
    entry = { data: undefined, error: null, loading: false, updatedAt: 0, waiting: false, quietUntil: 0, listeners: new Set(), controller: null, snapshot: EMPTY };
    entries.set(key, entry);
    evictIdle();
  }
  return entry;
}

function evictIdle() {
  if (entries.size <= MAX_IDLE_ENTRIES) return;
  for (const [key, entry] of entries) {
    if (entry.listeners.size === 0 && !entry.loading) entries.delete(key);
    if (entries.size <= MAX_IDLE_ENTRIES) return;
  }
}

function publish(entry: Entry) {
  entry.snapshot = { data: entry.data, error: entry.error, loading: entry.loading, updatedAt: entry.updatedAt, waiting: entry.waiting };
  entry.listeners.forEach((listener) => listener());
}

/** Leaves the entry ready for a new request at once, without waiting for the old one to fail. */
function cancel(entry: Entry) {
  if (!entry.controller) return;
  entry.controller.abort();
  entry.controller = null;
  entry.loading = false;
  entry.waiting = false;
  publish(entry);
}

/** After the server gave up on us, the app leaves it alone for a while. A tap on "retry" still asks at once. */
const QUIET_SECONDS = 30;

async function load(key: string, fetcher: (signal: AbortSignal) => Promise<unknown>) {
  const entry = entryFor(key);
  if (entry.loading) return;
  const controller = new AbortController();
  entry.controller = controller;
  entry.loading = true;
  publish(entry);
  try {
    const data = await patiently(
      () => fetcher(controller.signal),
      controller.signal,
      () => {
        if (entry.controller !== controller) return;
        entry.waiting = true;
        publish(entry);
      },
    );
    if (entry.controller !== controller) return;
    entry.data = data;
    entry.error = null;
    entry.updatedAt = Date.now();
    entry.quietUntil = 0;
  } catch (error) {
    if (entry.controller !== controller) return;
    // The last good data stays visible next to the error.
    entry.error = error as Error;
    if (error instanceof ApiError && (error.status === 503 || error.status === 429)) {
      entry.quietUntil = Date.now() + Math.max(QUIET_SECONDS, error.retryAfter ?? 0) * 1000;
    }
  }
  entry.loading = false;
  entry.waiting = false;
  entry.controller = null;
  publish(entry);
}

/** True around what is mounted but put away: it asks nothing until it comes back. */
export const RequestsPaused = createContext(false);

export interface ResourceOptions {
  /** Data younger than this is shown without a new request. */
  staleMs?: number;
  /** Repeats the request while the component is mounted and the app is active. */
  pollMs?: number;
  enabled?: boolean;
}

export interface Resource<T> extends Snapshot<T> {
  /** Pass false when nobody asked: a busy server is then left alone. */
  refresh: (byRider?: boolean) => void;
}

/** Small shared cache: one request per key, aborted when nobody listens any more. */
export function useResource<T>(
  key: string | null,
  fetcher: (signal: AbortSignal) => Promise<T>,
  { staleMs = 30_000, pollMs, enabled = true }: ResourceOptions = {},
): Resource<T> {
  const paused = use(RequestsPaused);
  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  const subscribe = useCallback(
    (listener: () => void) => {
      if (!key) return () => {};
      const entry = entryFor(key);
      entry.listeners.add(listener);
      return () => {
        entry.listeners.delete(listener);
        // Checked later: a page that is mounted again right away keeps the request.
        setTimeout(() => {
          if (entry.listeners.size === 0) cancel(entry);
        }, 0);
      };
    },
    [key],
  );
  const read = () => (key ? (entries.get(key)?.snapshot ?? EMPTY) : EMPTY) as Snapshot<T>;
  const snapshot = useSyncExternalStore(subscribe, read, read);

  const refresh = useCallback((byRider?: boolean) => {
    if (key && (byRider !== false || Date.now() >= entryFor(key).quietUntil)) void load(key, (signal) => fetcherRef.current(signal));
  }, [key]);

  useEffect(() => {
    if (!key || !enabled || paused) return;
    const refreshIfStale = (maxAge: number) => {
      if (Date.now() - entryFor(key).updatedAt >= maxAge) refresh(false);
    };
    refreshIfStale(staleMs);
    const timer = pollMs
      ? setInterval(() => {
          if (!inBackground()) refreshIfStale(pollMs * 0.5);
        }, pollMs)
      : null;
    const unsubscribe = onAppState((state) => {
      if (state === 'active') refreshIfStale(staleMs);
    });
    return () => {
      if (timer) clearInterval(timer);
      unsubscribe();
    };
  }, [key, enabled, paused, staleMs, pollMs, refresh]);

  return { ...snapshot, refresh };
}

/**
 * The same for something that may not be known yet: nothing is asked until then. The key and the
 * request are both built from the value, so that they cannot speak of two different things.
 */
export function useResourceFor<P, T>(
  wanted: P | null | undefined,
  keyOf: (wanted: P) => string,
  load: (wanted: P, signal: AbortSignal) => Promise<T>,
  options?: ResourceOptions,
): Resource<T> {
  const known = wanted ?? null;
  return useResource(
    known === null ? null : keyOf(known),
    (signal) => (known === null ? Promise.reject(new Error('nothing to ask')) : load(known, signal)),
    options,
  );
}

/** Stores what a change just returned, so that every page shows it at once. */
export function writeResource(key: string, data: unknown) {
  const entry = entryFor(key);
  cancel(entry);
  entry.data = data;
  entry.error = null;
  entry.quietUntil = 0;
  entry.updatedAt = Date.now();
  publish(entry);
}

export function invalidateResources(prefix: string) {
  for (const [key, entry] of entries) {
    if (key.startsWith(prefix)) entry.updatedAt = 0;
  }
}

/** Forgets the data itself, unlike `invalidateResources`: nothing of it can be shown again. */
export function clearResources(prefix: string) {
  for (const [key, entry] of entries) {
    if (!key.startsWith(prefix)) continue;
    cancel(entry);
    if (entry.listeners.size === 0) entries.delete(key);
    else {
      entry.data = undefined;
      entry.error = null;
      entry.quietUntil = 0;
      entry.updatedAt = 0;
      publish(entry);
    }
  }
}
