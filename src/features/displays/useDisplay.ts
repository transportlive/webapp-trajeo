import { useEffect, useState } from 'react';
import { api } from '@/api';
import { ApiError } from '@/api/client';
import { nextQuestion } from '@/lib/display';
import type { ShownBoard } from '@/models/board';

/** The link was cut, replaced, or its owner may not have it any more. It may come back: it is asked for again, slowly. */
const ENDED_SECONDS = 300;

export interface DisplayState {
  board: ShownBoard | null;
  ended: boolean;
  failed: boolean;
}

const NOTHING: DisplayState = { board: null, ended: false, failed: false };

/**
 * Asks again and again, for as long as the page is open. One question at a time, one answer kept: nothing
 * grows with the days. The last answer stays when the network is lost.
 */
export function useDisplay(secret: string | null): DisplayState {
  const [{ of, ...state }, setState] = useState<DisplayState & { of: string | null }>({ ...NOTHING, of: secret });
  useEffect(() => {
    if (!secret) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | null = null;
    let failures = 0;
    const ask = async () => {
      timer = null;
      let wait: number;
      try {
        const board = await api.display(secret, controller.signal);
        failures = 0;
        wait = nextQuestion(0, null);
        if (!controller.signal.aborted) setState({ of: secret, board, ended: false, failed: false });
      } catch (error) {
        const refused = error instanceof ApiError && error.status === 401;
        failures++;
        wait = refused ? ENDED_SECONDS : nextQuestion(failures, error instanceof ApiError ? error.retryAfter : null);
        if (!controller.signal.aborted) setState(({ of: before, board }) => ({ of: secret, board: refused || before !== secret ? null : board, ended: refused, failed: !refused }));
      }
      if (!controller.signal.aborted) timer = setTimeout(() => void ask(), wait * 1000);
    };
    // Back on the network, there is no reason to wait for the next turn.
    const now = () => {
      if (!timer || failures === 0) return;
      clearTimeout(timer);
      void ask();
    };
    const web = typeof window !== 'undefined' && typeof window.addEventListener === 'function';
    if (web) window.addEventListener('online', now);
    void ask();
    return () => {
      controller.abort();
      if (timer) clearTimeout(timer);
      if (web) window.removeEventListener('online', now);
    };
  }, [secret]);
  // What was said about another secret is not about this one.
  return of === secret ? state : NOTHING;
}
