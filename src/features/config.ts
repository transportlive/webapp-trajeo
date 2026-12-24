import { api } from '@/api/endpoints';
import type { Config } from '@/api/types';
import { syncServiceClock } from '@/lib/clock';
import { createStore, useStore } from '@/lib/store';

/** Null until the server answered: features behind a flag stay hidden until then. */
export const serverConfig = createStore<{ config: Config | null }>({ config: null });

/** The app may call its data live only when this says so: a recording is not, and neither is an unknown source. */
export const useFeedMode = () => useStore(serverConfig, (state) => state.config?.feedMode ?? null);

export async function loadConfig() {
  const config = await api.config();
  syncServiceClock(config.serverTime);
  serverConfig.set({ config });
}
