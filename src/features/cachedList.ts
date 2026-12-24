import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import type { Answer } from '@/api/client';

/**
 * A list that opens with the copy of the device, then follows the server when it changed.
 * `accept` must throw on a copy that it cannot read, before keeping anything of it.
 */
export function cachedList<T>(key: string, fetchList: (etag: string | null) => Promise<Answer<T | null>>, accept: (list: T) => void): () => Promise<void> {
  let etag: string | null = null;
  let opened = false;
  let loading: Promise<void> | null = null;

  const readCopy = async () => {
    try {
      const stored = await AsyncStorage.getItem(key);
      if (!stored) return;
      const copy = JSON.parse(stored) as { etag: string | null; list: T };
      accept(copy.list);
      etag = copy.etag;
    } catch {
      // Cut short, or written by another version of the app: the server has a good one.
      await AsyncStorage.removeItem(key).catch(() => {});
    }
  };

  const load = async () => {
    if (!opened) await readCopy();
    opened = true;
    const known = etag;
    // Browsers revalidate by themselves; a manual header would only add a CORS preflight.
    const { body, headers } = await fetchList(Platform.OS === 'web' ? null : known);
    const received = headers.get('ETag');
    if (!body || (received !== null && received === known)) return;
    accept(body);
    etag = received;
    await AsyncStorage.setItem(key, JSON.stringify({ etag, list: body })).catch(() => {});
  };

  return () =>
    (loading ??= load().finally(() => {
      loading = null;
    }));
}
