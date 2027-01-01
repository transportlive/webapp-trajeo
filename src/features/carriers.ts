import { useMemo } from 'react';
import { api } from '@/api';
import { ApiError } from '@/api/client';
import type { Carrier } from '@/models/carrier';
import { cachedList } from '@/features/cachedList';
import { preferences } from '@/features/preferences';
import type { NetworkFilter } from '@/lib/networkFilter';
import { language } from '@/i18n/language';
import { usableFilter } from '@/lib/networkFilter';
import { createStore, useStore } from '@/lib/store';

/** Names, colours, kinds, abilities and links all come from the server: a new carrier needs no new app. */
export const carriers = createStore<{ items: Carrier[]; byId: Map<string, Carrier> }>({ items: [], byId: new Map() });

/** As the server names them. */
let known: Carrier[] = [];

/** "STIB-MIVB" is "MIVB" for a Dutch speaker: the full name holds the French one, then the Dutch one. */
function named(carrier: Carrier): Carrier {
  if (language() !== 'nl') return carrier;
  const [french, dutch] = carrier.name.split('-');
  return dutch && french === carrier.shortName ? { ...carrier, shortName: dutch } : carrier;
}

/** Also when the language changes. */
export function nameCarriers(): void {
  const items = known.map(named);
  carriers.set({ items, byId: new Map(items.map((carrier) => [carrier.id, carrier])) });
}

const loadList = cachedList(
  'trajeo.carriers',
  (etag) => api.carriers(etag),
  ({ items }) => {
    known = items;
    nameCarriers();
  },
);

export async function loadCarriers(): Promise<void> {
  try {
    await loadList();
  } catch (error) {
    // A server of one network has no such list.
    if (!(error instanceof ApiError && error.status === 404)) throw error;
  }
}

export const useCarriers = () => useStore(carriers, (state) => state.items);

export const useCarrier = (carrierId: string | null | undefined) => useStore(carriers, (state) => (carrierId ? state.byId.get(carrierId) : undefined));

/** "TEC, STIB": how a list of ids is written in a sentence. */
export const carrierNames = (ids: string[]) => ids.map((id) => carriers.get().byId.get(id)?.shortName ?? id).join(', ');
/** The same, drawn again when the names come after the page. */
export function useCarrierNames() {
  const byId = useStore(carriers, (state) => state.byId);
  return (ids: string[]) => ids.map((id) => byId.get(id)?.shortName ?? id).join(', ');
}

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
