import { ApiError } from './client';

/** First request included. */
const MAX_TRIES = 4;
/** Beyond this wait the rider is told to come back later instead. */
const MAX_WAIT_SECONDS = 30;

/**
 * Seconds before the next try. What the server asked for is a minimum; the part that doubles is
 * drawn at random, so that phones refused together do not come back together.
 */
export function retryDelay(attempt: number, retryAfter: number | null, random = Math.random): number {
  return (retryAfter ?? 0) + 2 ** attempt * (0.5 + random() / 2);
}

function pause(seconds: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve();
    const done = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, seconds * 1000);
    signal?.addEventListener('abort', done);
  });
}

/**
 * Reads again when the server has no room (503), a few times and with an increasing wait. Never
 * after a 429: each new try would only use up the allowance. For reads only, not for reports.
 */
export async function patiently<T>(read: (signal?: AbortSignal) => Promise<T>, signal?: AbortSignal, onWait?: (error: ApiError) => void): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await read(signal);
    } catch (error) {
      const wait = error instanceof ApiError && error.status === 503 && attempt < MAX_TRIES - 1 ? retryDelay(attempt, error.retryAfter) : null;
      if (wait === null || wait > MAX_WAIT_SECONDS || signal?.aborted) throw error;
      onWait?.(error as ApiError);
      await pause(wait, signal);
      if (signal?.aborted) throw error;
    }
  }
}
