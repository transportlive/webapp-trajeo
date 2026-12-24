import { useEffect } from 'react';
import { useCarriers, carrierNames, useMapFilter } from '@/features/carriers';
import { loadConfig, serverConfig } from '@/features/config';
import { strings } from '@/i18n';
import { inBackground } from '@/lib/appActive';
import type { NetworkFilter } from '@/lib/networkFilter';
import { useStore } from '@/lib/store';
import type { Carrier } from '@/models/carrier';
import type { CarrierPace } from '@/models/config';

/** At this pace the map no longer looks live. Above 60 s, the usual pace of a carrier that nobody looks at. */
const RARE_SECONDS = 120;
/** The feed is late as a whole beyond this age, or beyond two and a half readings. */
const FEED_STALE_SECONDS = 120;
const LATE_READINGS = 2.5;
/** The pace rises when somebody starts to look: the first answer is soon out of date. */
const FIRST_LOOK_MS = 60_000;
const NEXT_LOOKS_MS = 180_000;

export interface RarePositions {
  carriers: string[];
  /** Slowest of them. */
  seconds: number;
  /** All that the map shows with a measured position: no name is needed. */
  everywhere: boolean;
}

/** What the map shows of `paces`. A pace of null is unknown, not slow. */
export function rarePositions(paces: CarrierPace[], filter: NetworkFilter, known: Pick<Carrier, 'id' | 'kinds'>[]): RarePositions | null {
  const shown = paces.filter(({ carrierId }) => {
    const kinds = known.find(({ id }) => id === carrierId)?.kinds;
    return (!filter.carriers.length || filter.carriers.includes(carrierId)) && (!filter.kinds.length || !kinds || kinds.some((kind) => filter.kinds.includes(kind)));
  });
  const rare = shown.filter(({ positionsSeconds }) => (positionsSeconds ?? 0) >= RARE_SECONDS);
  if (rare.length === 0) return null;
  return { carriers: rare.map(({ carrierId }) => carrierId), seconds: Math.max(...rare.map(({ positionsSeconds }) => positionsSeconds ?? 0)), everywhere: rare.length === shown.length };
}

/** The live frame has the date of the most recent feed, so the fastest carrier decides. */
export function staleAfter(paces: CarrierPace[]): number {
  const fastest = Math.min(...paces.flatMap(({ positionsSeconds }) => positionsSeconds ?? []));
  return Number.isFinite(fastest) ? Math.max(FEED_STALE_SECONDS, fastest * LATE_READINGS) : FEED_STALE_SECONDS;
}

const NONE: CarrierPace[] = [];

/** Only a live service has a pace: a recording is read from the disk. */
const usePaces = () => useStore(serverConfig, ({ config }) => (config?.feedMode === 'live' ? (config.refresh ?? NONE) : NONE));

export const useStaleAfter = () => staleAfter(usePaces());

export function useRareNotice(): string | null {
  const rare = rarePositions(usePaces(), useMapFilter(), useCarriers());
  return rare && strings.map.rare(rare.everywhere ? null : carrierNames(rare.carriers), rare.seconds);
}

/** Reads the pace again while somebody looks at the map. A server that announces none is not asked. */
export function usePaceWatch(isLooking: boolean) {
  const isAnnounced = usePaces().length > 0;
  useEffect(() => {
    if (!isLooking || !isAnnounced) return;
    let timer: ReturnType<typeof setTimeout>;
    const plan = (wait: number) => {
      timer = setTimeout(() => {
        if (!inBackground()) void loadConfig().catch(() => {});
        plan(NEXT_LOOKS_MS);
      }, wait);
    };
    plan(FIRST_LOOK_MS);
    return () => clearTimeout(timer);
  }, [isLooking, isAnnounced]);
}
