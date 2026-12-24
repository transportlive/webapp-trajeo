import { useEffect } from 'react';
import { useMapFilter } from '@/features/carriers';
import { followedRouteIds, follows } from '@/features/follows';
import { mapDriver } from '@/features/mapDriver';
import { scene } from '@/features/mapScene';
import { network } from '@/features/network';
import { preferences } from '@/features/preferences';
import type { NetworkFilter } from '@/lib/networkFilter';
import { NO_FILTER, passes } from '@/lib/networkFilter';
import { useStore } from '@/lib/store';
import type { Palette, Scheme } from '@/theme/tokens';

/** Decided from the line of the vehicle, not from its presence: a stream narrowed too much would take it away again. */
function knownToPass(handle: number, filter: NetworkFilter): boolean {
  const record = mapDriver.positionOf(handle);
  return record !== null && passes(filter, network.get().at(record.routeIndex));
}

/** Tells the map which vehicles to ask for and which ones to draw, from the open page and the choices of the rider. */
export function useVehicleFilter(scheme: Scheme, palette: Palette) {
  const current = useStore(scene, (state) => state);
  const items = useStore(follows, (state) => state.items);
  const lateOnly = useStore(preferences, (state) => state.lateOnly);
  const followedOnly = useStore(preferences, (state) => state.followedOnly);
  const picked = useMapFilter();

  useEffect(() => {
    const { selectedVehicle, onlyRouteId, focusRouteId } = current;
    // A line opened by its link is shown whatever the filter.
    const filter = onlyRouteId ? NO_FILTER : picked;
    mapDriver.setStream(onlyRouteId ? [onlyRouteId] : null, selectedVehicle === null || knownToPass(selectedVehicle, filter) ? filter : NO_FILTER);
    mapDriver.setContext({
      scheme,
      palette,
      selected: selectedVehicle,
      focusRouteId,
      onlyRoutes: onlyRouteId ? new Set([onlyRouteId]) : followedOnly ? followedRouteIds(items) : null,
      filter,
      lateOnly: lateOnly && !onlyRouteId && selectedVehicle === null,
    });
  }, [scheme, palette, current, followedOnly, lateOnly, picked, items]);
}
