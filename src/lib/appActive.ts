import { AppState } from 'react-native';
import type { AppStateStatus } from 'react-native';

const listeners = new Set<(state: AppStateStatus) => void>();
let started = false;

/** One native listener shared by every screen that waits for the app to come back. */
export function onAppState(listener: (state: AppStateStatus) => void): () => void {
  if (!started) {
    started = true;
    AppState.addEventListener('change', (state) => listeners.forEach((run) => run(state)));
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const inBackground = () => AppState.currentState === 'background';
