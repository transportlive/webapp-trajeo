import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

export interface Store<T> {
  get: () => T;
  set: (update: Partial<T> | ((state: T) => Partial<T>)) => void;
  subscribe: (listener: () => void) => () => void;
}

export function createStore<T extends object>(initial: T): Store<T> {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set: (update) => {
      const patch = typeof update === 'function' ? update(state) : update;
      const changed = (Object.keys(patch) as (keyof T)[]).some((key) => !Object.is(patch[key], state[key]));
      if (!changed) return;
      state = { ...state, ...patch };
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** The selector must return a primitive or a reference held by the store. */
export function useStore<T extends object, S>(store: Store<T>, selector: (state: T) => S): S {
  const read = () => selector(store.get());
  return useSyncExternalStore(store.subscribe, read, read);
}

export interface PersistedStore<T> extends Store<T> {
  /** Resolves once the stored value, if any, has been read. */
  ready: Promise<void>;
}

/** Device-only store. Changes made before hydration win over stored values. */
export function createPersistedStore<T extends object>(key: string, initial: T): PersistedStore<T> {
  const store = createStore(initial);
  let hydrated = false;
  const touched = new Set<string>();

  const save = () => {
    AsyncStorage.setItem(key, JSON.stringify(store.get())).catch(() => {
      // Storage can be full or blocked (private browsing): the session still works.
    });
  };

  const ready = AsyncStorage.getItem(key)
    .then((raw) => {
      if (!raw) return;
      const stored = JSON.parse(raw) as Partial<T>;
      const patch: Partial<T> = {};
      for (const name of Object.keys(initial) as (keyof T & string)[]) {
        if (name in stored && !touched.has(name)) patch[name] = stored[name];
      }
      store.set(patch);
    })
    .catch(() => {})
    .then(() => {
      hydrated = true;
      if (touched.size > 0) save();
    });

  return {
    ...store,
    ready,
    set: (update) => {
      const patch = typeof update === 'function' ? update(store.get()) : update;
      if (!hydrated) Object.keys(patch).forEach((name) => touched.add(name));
      store.set(patch);
      if (hydrated) save();
    },
  };
}
