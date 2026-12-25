import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { WEB_ORIGIN } from '@/config';
import { isReloadTime } from '@/lib/display';

const onWeb = Platform.OS === 'web';

export const siteOrigin = () => (onWeb ? window.location.origin : WEB_ORIGIN);
/** As a person writes it. */
export const spokenAddress = (path: string) => siteOrigin().replace(/^https?:\/\//, '') + path;

/** Loads the page again in the night, only when the site answers: a television must not end on an error page. */
export function useNightlyReload(ready: boolean) {
  const [openedAt] = useState(() => Date.now() / 1000);
  useEffect(() => {
    if (!onWeb || !ready) return;
    const timer = setInterval(() => {
      if (!isReloadTime(openedAt, Date.now() / 1000, new Date().getHours())) return;
      fetch(window.location.pathname, { cache: 'no-store' }).then(
        (answer) => {
          if (answer.ok) window.location.reload();
        },
        () => {},
      );
      // Not all the screens at the same minute.
    }, (20 + Math.random() * 20) * 60_000);
    return () => clearInterval(timer);
  }, [openedAt, ready]);
}

/** A browser only fills the screen when it is touched. */
export function fillScreen() {
  if (onWeb && !document.fullscreenElement) void document.documentElement.requestFullscreen?.().catch(() => {});
}
