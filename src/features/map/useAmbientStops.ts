import type { FeatureCollection } from 'geojson';
import { useMemo, useState } from 'react';
import { api } from '@/api';
import { useMapFilter } from '@/features/carriers';
import { follows } from '@/features/follows';
import { collection, stopFeature } from '@/features/mapScene';
import type { Bbox } from '@/lib/geo';
import { bboxContains, padBbox } from '@/lib/geo';
import { formatStopName } from '@/lib/network';
import { useResourceFor } from '@/api/resource';
import { useStore } from '@/lib/store';
import type { MapView } from '@/map/types';
import { EMPTY_COLLECTION } from '@/map/types';

const MIN_ZOOM = 14;

/** Stops around the centre of the map, loaded with a margin so that small moves reuse them. */
export function useAmbientStops(view: MapView | null, enabled: boolean): FeatureCollection {
  const picked = useMapFilter();
  const items = useStore(follows, (state) => state.items);
  const [area, setArea] = useState<Bbox | null>(null);
  const wanted = enabled && view !== null && view.zoom >= MIN_ZOOM;
  if (wanted && !(area && bboxContains(area, view.bbox))) setArea(padBbox(view.bbox, 0.4));
  const { data } = useResourceFor(
    wanted ? area : null,
    (bbox) => `stops/${bbox.map((value) => value.toFixed(3)).join()}/${picked.carriers.join()}`,
    (bbox, signal) => api.stops(bbox, 'station', signal, picked.carriers),
    { staleMs: 3_600_000 },
  );
  const followed = useMemo(() => new Set(items.filter((item) => item.kind === 'stop').map((item) => item.id)), [items]);
  return useMemo(() => {
    if (!wanted || !data) return EMPTY_COLLECTION;
    const shown = data.items.filter(({ kinds }) => picked.kinds.length === 0 || !kinds || kinds.some((kind) => picked.kinds.includes(kind)));
    return collection(shown.map((stop) => stopFeature({ ...stop, name: formatStopName(stop.name).stop }, followed.has(stop.id) ? 'followed' : 'plain')));
  }, [wanted, data, followed, picked.kinds]);
}
