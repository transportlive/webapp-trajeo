import { connectivity } from './client';

/** Retries in the background, after a growing wait or as soon as the network is back. Returns what stops it. */
export function keepTrying(task: () => Promise<unknown>): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let attempt = 0;
  let over = false;
  const stop = () => {
    over = true;
    clearTimeout(timer);
    unsubscribe();
  };
  const run = () => {
    clearTimeout(timer);
    timer = undefined;
    task().then(stop, () => {
      if (!over) timer = setTimeout(run, Math.min(60_000, 2_000 * 2 ** attempt++));
    });
  };
  let { offline } = connectivity.get();
  const unsubscribe = connectivity.subscribe(() => {
    const back = offline && !connectivity.get().offline;
    offline = connectivity.get().offline;
    if (back && timer !== undefined) run();
  });
  run();
  return stop;
}
