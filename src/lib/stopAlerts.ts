import type { Alert } from '@/models/alert';

/** NO_SERVICE of GTFS-realtime. */
const NO_SERVICE = 1;

/** The operator says that this stop is not served. Without a stop, the same effect is about cancelled trips. */
export const closesStop = (alert: Alert) => alert.effect === NO_SERVICE && alert.stopIds.length > 0;

const since = (alert: Alert) => Math.max(0, ...alert.periods.map(({ start }) => start ?? 0));

/** A stop that is not served first, then the newest. */
export const byImportance = (alerts: Alert[]) => [...alerts].sort((a, b) => Number(closesStop(b)) - Number(closesStop(a)) || since(b) - since(a));
