/** The browser lets go of the lock each time the page is hidden, and some televisions do not have it. */
export function keepAwake(): () => void {
  const { wakeLock } = navigator as Partial<Navigator>;
  if (!wakeLock) return () => {};
  let lock: WakeLockSentinel | null = null;
  let stopped = false;
  const ask = () => {
    if (stopped || document.visibilityState !== 'visible' || (lock && !lock.released)) return;
    wakeLock.request('screen').then(
      (given) => {
        // Two answers may come together: the older one is let go.
        void lock?.release();
        lock = given;
        if (stopped) void given.release();
      },
      () => {},
    );
  };
  ask();
  // A refusal may be about the moment only, such as a weak battery.
  const timer = setInterval(ask, 60_000);
  document.addEventListener('visibilitychange', ask);
  return () => {
    stopped = true;
    clearInterval(timer);
    document.removeEventListener('visibilitychange', ask);
    void lock?.release();
  };
}
