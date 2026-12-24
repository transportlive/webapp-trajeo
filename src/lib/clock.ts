import { useEffect, useState } from 'react';
import { inBackground, onAppState } from './appActive';

/**
 * The service clock may differ from the device clock (wrong phone clock, or a
 * backend replaying a recording). Every age and countdown uses this clock.
 */
let offsetMs = 0;
const offsetListeners = new Set<() => void>();

export function syncServiceClock(serverSeconds: number, receivedAtMs = Date.now()) {
  if (!Number.isFinite(serverSeconds) || serverSeconds <= 0) return;
  const next = serverSeconds * 1000 - receivedAtMs;
  // Header precision is one second: ignore jitter below that.
  if (Math.abs(next - offsetMs) <= 1500) return;
  offsetMs = next;
  offsetListeners.forEach((listener) => listener());
}

export const serviceNowMs = () => Date.now() + offsetMs;
/** Service time, in seconds, of a moment read on the device clock. */
export const toServiceTime = (deviceMs: number) => Math.floor((deviceMs + offsetMs) / 1000);
export const serviceNow = () => Math.floor(serviceNowMs() / 1000);

/** Re-renders the caller every `intervalMs`, and not at all in the background. */
export function useServiceNow(intervalMs = 10_000): number {
  const [now, setNow] = useState(serviceNow);
  useEffect(() => {
    const tick = () => {
      if (!inBackground()) setNow(serviceNow());
    };
    // The clock may have been set between the first render and this effect.
    tick();
    // Without this, every age stays wrong until the next tick.
    offsetListeners.add(tick);
    const timer = setInterval(tick, intervalMs);
    const unsubscribe = onAppState(tick);
    return () => {
      offsetListeners.delete(tick);
      clearInterval(timer);
      unsubscribe();
    };
  }, [intervalMs]);
  return now;
}
