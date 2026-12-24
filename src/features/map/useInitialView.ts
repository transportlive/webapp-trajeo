import { useEffect, useState } from 'react';
import { mapBounds, serverConfig } from '@/features/config';
import { mapDriver } from '@/features/mapDriver';
import { focusMap, pageOwnsCamera } from '@/features/mapScene';
import { preferences } from '@/features/preferences';
import type { Bbox, LatLon } from '@/lib/geo';
import { bboxOfView } from '@/lib/visibleArea';

/** Close to the zoom that shows the whole country on a phone. */
const COUNTRY_ZOOM = 6.5;

export type InitialView = { bbox: Bbox } | { center: LatLon; zoom: number };

/** Where the map opens: the last view of this device, else the area of the networks. Null until the device store answered. */
export function useInitialView(area: { width: number; height: number }): InitialView | null {
  const [initialView, setInitialView] = useState<InitialView | null>(null);
  useEffect(() => {
    void preferences.ready.then(() => setInitialView(preferences.get().lastView ?? { bbox: mapBounds() }));
  }, []);

  // The vehicles are asked for while the map is still being downloaded.
  const ready = area.height > 0;
  useEffect(() => {
    if (!initialView || !ready || mapDriver.bbox) return;
    if ('bbox' in initialView) mapDriver.setView(initialView.bbox, COUNTRY_ZOOM);
    else mapDriver.setView(bboxOfView(initialView.center, initialView.zoom, area.width, area.height), initialView.zoom);
  }, [initialView, ready, area]);

  // The server may cover another area than the one this app was built with. A map that was moved, by hand or by a page opened from a link, is left alone.
  const shown = initialView && 'bbox' in initialView ? initialView.bbox : null;
  useEffect(() => {
    if (!shown || preferences.get().lastView) return;
    return serverConfig.subscribe(() => {
      if (pageOwnsCamera()) return;
      const wanted = mapBounds();
      if (wanted.join() !== shown.join() && mapDriver.zoom < COUNTRY_ZOOM + 1.5) focusMap({ bbox: wanted });
    });
  }, [shown]);
  return initialView;
}
