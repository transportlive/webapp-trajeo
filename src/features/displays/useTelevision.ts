import { useEffect, useState } from 'react';
import { api } from '@/api';
import { ApiError } from '@/api/client';
import { nextQuestion } from '@/lib/display';
import { createPersistedStore, useStore } from '@/lib/store';
import type { DisplayState } from './useDisplay';
import { useDisplay } from './useDisplay';

const POLL_SECONDS = 5;

interface Kept {
  /** Opens the board. */
  display: string | null;
  /** Receives the one above once the code is typed. It is never shown. */
  waiting: string | null;
  code: string | null;
}

/** In the browser of the television: it goes on by itself after a power cut. */
export const kept = createPersistedStore<Kept>('trajeo.television', { display: null, waiting: null, code: null });

/** Shows a code until somebody types it. A code that runs out gives way to another one. */
function usePairing(active: boolean): { failed: boolean } {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    const { signal } = controller;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let failures = 0;
    /** The clock of a television can be wrong or jump: only how long it has waited counts. */
    let left = 600;

    /** Seconds before the next step. */
    const step = async (): Promise<number> => {
      const { waiting } = kept.get();
      if (!waiting) {
        const opened = await api.openTelevision(signal);
        if (signal.aborted) return 0;
        left = opened.expiresIn;
        kept.set({ waiting: opened.secret, code: opened.code });
        return POLL_SECONDS;
      }
      try {
        const { secret } = await api.awaitTelevision(waiting, signal);
        // Both at once: a power cut leaves either the old state, which asks again, or the new one.
        if (secret && !signal.aborted) kept.set({ display: secret, waiting: null, code: null });
        return POLL_SECONDS;
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 401) throw error;
        if (!signal.aborted) kept.set({ waiting: null, code: null });
        return 0;
      }
    };
    const run = async () => {
      timer = null;
      let wait: number;
      try {
        wait = await step();
        failures = 0;
        if (!signal.aborted) setFailed(false);
      } catch (error) {
        wait = nextQuestion(++failures, error instanceof ApiError ? error.retryAfter : null);
        if (!signal.aborted) setFailed(true);
      }
      left -= wait;
      if (signal.aborted) return;
      // Nobody can type this one any more. Its secret stays: it may have been typed just before the cut.
      if (left <= 0 && failures) kept.set({ code: null });
      timer = setTimeout(() => void run(), wait * 1000);
    };
    const now = () => {
      if (!timer || failures === 0) return;
      clearTimeout(timer);
      void run();
    };
    const web = typeof window !== 'undefined' && typeof window.addEventListener === 'function';
    if (web) window.addEventListener('online', now);
    void run();
    return () => {
      controller.abort();
      if (timer) clearTimeout(timer);
      if (web) window.removeEventListener('online', now);
    };
  }, [active]);
  return { failed: active && failed };
}

export interface TelevisionState extends DisplayState {
  /** What to show without a board. */
  code: string | null;
  /** It had a board before. */
  known: boolean;
  /** Nothing is known yet: neither a board nor a code is on its way. */
  starting: boolean;
}

export function useTelevision(): TelevisionState {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let mounted = true;
    void kept.ready.then(() => mounted && setReady(true));
    return () => {
      mounted = false;
    };
  }, []);
  const secret = useStore(kept, ({ display }) => display);
  const code = useStore(kept, ({ code: shown }) => shown);
  const display = useDisplay(ready ? secret : null);
  // An old secret is asked for again now and then: the account of its owner may be open again.
  const pairs = ready && (!secret || display.ended);
  const pairing = usePairing(pairs);
  return { ...display, failed: display.failed || pairing.failed, code: pairs ? code : null, known: secret !== null, starting: !pairs };
}

/** The television lets go of its board. Without the network it still stops here; its owner sees it in the list. */
export async function leaveBoard() {
  const { display } = kept.get();
  kept.set({ display: null, waiting: null, code: null });
  if (display) await api.leaveTelevision(display).catch(() => {});
}
