import { useEffect, useEffectEvent } from 'react';

/** Closes what floats over the page, as everywhere on the web. */
export function useEscape(onEscape: () => void) {
  const close = useEffectEvent(onEscape);
  useEffect(() => {
    const listen = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) close();
    };
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, []);
}
