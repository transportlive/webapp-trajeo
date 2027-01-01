import { network } from '@/features/network';
import { strings } from '@/i18n';
import { compareNumbers } from '@/i18n/formats';
import { kindOfRoute } from '@/lib/network';
import { useStore } from '@/lib/store';
import { formatClock, formatDate } from '@/lib/time';
import type { Detour } from '@/models/detour';
import type { Route } from '@/models/route';

const TITLES = { active: 'observed', ending: 'ending', unknown: 'unknown', over: 'over' } as const;
export const detourTitle = (state: Detour['state']) => strings.detour[TITLES[state]];

export const detourRouteIds = (detour: Detour) => [...new Set(detour.ways.flatMap((way) => way.lines.map((line) => line.routeId)))];

/** The list of lines may come after a page opened from a link: it is then drawn again. */
export const useLines = () => useStore(network, (state) => state.byId);

/** One line of each number, in the order of the numbers. */
export function routesOf(ids: string[], byId = network.get().byId): Route[] {
  const routes = ids.flatMap((id) => byId.get(id) ?? []);
  return [...new Map(routes.map((route) => [route.shortName, route])).values()].sort((a, b) => compareNumbers(a.shortName, b.shortName));
}

/** "14:10", or "20 décembre, 14:10" when it was another day. */
export function formatMoment(at: number, now: number): string {
  return formatDate(at) === formatDate(now) ? formatClock(at) : `${formatDate(at)}, ${formatClock(at)}`;
}

/** "Depuis 14:10, 5 bus". */
export function detourSummary(detour: Detour, now: number, byId = network.get().byId): string {
  if (detour.state === 'over') return strings.detour.overSince(formatMoment(detour.ended ?? detour.lastSeen, now));
  const routes = routesOf(detourRouteIds(detour), byId);
  const isBus = routes.length > 0 && routes.every((route) => kindOfRoute(route) === 'bus');
  return strings.detour.since(formatMoment(detour.since, now), (isBus ? strings.detour.buses : strings.detour.vehicles)(detour.vehicles));
}
