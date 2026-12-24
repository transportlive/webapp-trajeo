import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMemo } from 'react';
import { Platform } from 'react-native';
import { api } from '@/api';
import { ApiError } from '@/api/client';
import type { Carrier } from '@/models/carrier';
import { preferences } from '@/features/preferences';
import type { NetworkFilter } from '@/lib/networkFilter';
import { usableFilter } from '@/lib/networkFilter';
import { createStore, useStore } from '@/lib/store';

const KEY = 'navibee.carriers';

/** Names, colours, kinds, abilities and links all come from the server: a new carrier needs no new app. */
export const carriers = createStore<{ items: Carrier[]; byId: Map<string, Carrier> }>({ items: [], byId: new Map() });

let etag: string | null = null;

const accept = (items: Carrier[]) => carriers.set({ items, byId: new Map(items.map((carrier) => [carrier.id, carrier])) });

/** The copy of the device first, then the one of the server when it changed. */
export async function loadCarriers(): Promise<void> {
  if (carriers.get().items.length === 0) {
    const stored = await AsyncStorage.getItem(KEY).catch(() => null);
    if (stored) {
      const cached = JSON.parse(stored) as { etag: string | null; items: Carrier[] };
      etag = cached.etag;
      accept(cached.items);
    }
  }
  try {
    const answer = await api.carriers(Platform.OS === 'web' ? null : etag);
    if (!answer.body) return;
    etag = answer.headers.get('ETag');
    accept(answer.body.items);
    await AsyncStorage.setItem(KEY, JSON.stringify({ etag, items: answer.body.items })).catch(() => {});
  } catch (error) {
    // A server of one network has no such list.
    if (!(error instanceof ApiError && error.status === 404)) throw error;
  }
}

export const useCarriers = () => useStore(carriers, (state) => state.items);

export const useCarrier = (carrierId: string | null | undefined) => useStore(carriers, (state) => (carrierId ? state.byId.get(carrierId) : undefined));

/** "TEC, STIB": how a list of ids is written in a sentence. */
export const carrierNames = (ids: string[]) => ids.map((id) => carriers.get().byId.get(id)?.shortName ?? id).join(', ');

/** What the map shows, as picked on this device. */
export function useMapFilter(): NetworkFilter {
  const items = useCarriers();
  const picked = useStore(preferences, (state) => state.mapFilter);
  return useMemo(() => usableFilter(picked, items), [picked, items]);
}

/** What a trip may use. Kept apart from the map: hiding buses there is no reason to walk. */
export function useTripFilter(): NetworkFilter {
  const items = useCarriers();
  const picked = useStore(preferences, (state) => state.tripFilter);
  return useMemo(() => usableFilter(picked, items), [picked, items]);
}
