import { strings } from '@/i18n';
import { placeName } from '@/i18n/names';
import type { Detour } from '@/models/detour';
import type { PlanLeg } from '@/models/itinerary';
import { Notice } from '@/ui/States';
import { openDetour } from './DetourRow';
import { routesOf, useLines } from './texts';
import { isActive, useStopDetours } from './useDetours';

/** On the page of a stop: which lines probably pass it by. */
export function StopDetours({ stopId }: { stopId: string }) {
  const byId = useLines();
  const detours = useStopDetours(stopId).filter(isActive);
  return detours.map((detour) => {
    const routes = routesOf([...new Set(detour.stops.flatMap((stop) => stop.routeIds))], byId);
    if (!routes.length) return null;
    const lines = strings.detour.line(routes.map((route) => route.shortName));
    return <Notice key={detour.id} text={strings.detour.stopNotice(lines)} tone="detour" action={strings.detour.see} onAction={() => openDetour(detour.id)} />;
  });
}

/** What a detour means for the ride of someone: nothing, a longer way, or a stop that is not served. */
export function rideThrough(leg: Pick<PlanLeg, 'tripId' | 'stops'>, detours: Detour[]): { detour: Detour; missed: string[] } | null {
  for (const detour of detours) {
    const passage = detour.passages?.find((item) => item.tripId === leg.tripId);
    if (!passage || !leg.stops.length) continue;
    const ids = leg.stops.map((stop) => stop.stopId);
    const ends = [leg.stops[0], leg.stops[leg.stops.length - 1]];
    const missed = ends.filter((stop) => passage.missedStopIds.includes(stop.stopId)).map((stop) => placeName(stop.name));
    // Aboard over the whole section, or for a part of it.
    const isCrossed = passage.missedStopIds.some((id) => ids.includes(id)) || (ids.includes(passage.afterStopId ?? '') && ids.includes(passage.beforeStopId ?? ''));
    if (missed.length || isCrossed) return { detour, missed };
  }
  return null;
}

/** A warning only: the plan itself is not changed. */
export function TripDetour({ leg, line, detours }: { leg: PlanLeg; line: string; detours: Detour[] }) {
  const found = rideThrough(leg, detours);
  if (!found) return null;
  const { detour, missed } = found;
  return (
    <Notice
      text={missed.length ? strings.detour.tripMissed(line, missed.join(', ')) : strings.detour.trip(line)}
      tone="detour"
      action={strings.detour.see}
      onAction={() => openDetour(detour.id)}
    />
  );
}
