import { useCallback, useEffect, useState } from 'react';
import { preferences } from '@/features/preferences';
import { useStore } from '@/lib/store';

/**
 * The panel of the map, or its bottom sheet, can be put away. The choice is kept on the device.
 * What is opened from the map brings it back for that time only.
 */
export function usePanel(holdsPage: boolean, slideMs: number) {
  const putAway = useStore(preferences, (state) => state.panelHidden);
  const [opened, setOpened] = useState(holdsPage);
  const collapsed = putAway && !opened;

  // Its content leaves the keyboard, the screen readers and the network once it is out of sight.
  const [gone, setGone] = useState(collapsed);
  if (gone && !collapsed) setGone(false);
  useEffect(() => {
    if (!collapsed) return;
    const timer = setTimeout(() => setGone(true), slideMs);
    return () => clearTimeout(timer);
  }, [collapsed, slideMs]);

  const setCollapsed = useCallback((next: boolean) => {
    preferences.set({ panelHidden: next });
    if (next) setOpened(false);
  }, []);
  return { collapsed, gone: gone && collapsed, setCollapsed, setOpened };
}
