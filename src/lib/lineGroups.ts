import type { Route } from '@/models/route';
import { kindOfRoute, normalizeText } from './network';
import { compareNumbers } from '@/i18n/formats';
import { placeName } from '@/i18n/names';

/** What a rider calls one line, though its carrier may publish it as many routes. */
export interface LineGroup {
  key: string;
  /** Gives the sign. */
  route: Route;
  ids: string[];
  /** What tells it apart from another line of the same carrier and number at this place. */
  detail: string | null;
}

/** The same words in any order: some carriers publish each direction as a line of its own. */
const placesOf = (route: Route) => normalizeText(route.longName).split(' ').sort().join(' ');

/**
 * "IC" or "S1" is a kind of service, with one route per pair of terminals. The number of a bus names
 * one line: the same number with another course is another line.
 */
export const isService = (route: Route) => kindOfRoute(route) === 'train' || !/\d/.test(route.shortName);

function groupKey(route: Route): string {
  const { carrierId, shortName, color, area } = route;
  return [carrierId, shortName, color, kindOfRoute(route), area, isService(route) ? '' : placesOf(route)].join('/');
}

const numberOf = ({ route }: LineGroup) => `${route.carrierId}/${route.shortName}`;

/** The lines of a place, those with the most routes first, then by number. */
export function groupLines(routes: Route[]): LineGroup[] {
  const groups = new Map<string, LineGroup>();
  for (const route of routes) {
    const key = groupKey(route);
    const known = groups.get(key);
    if (known) known.ids.push(route.id);
    else groups.set(key, { key, route, ids: [route.id], detail: null });
  }
  const list = [...groups.values()];
  for (const group of list) {
    const others = list.filter((other) => other !== group && numberOf(other) === numberOf(group));
    if (others.length === 0) continue;
    const { area, longName } = group.route;
    group.detail = area && others.every((other) => other.route.area !== area) ? area : placeName(longName);
  }
  return list.sort(
    (a, b) => Number(isService(b.route)) - Number(isService(a.route)) || (isService(a.route) ? b.ids.length - a.ids.length : 0) || compareNumbers(a.route.shortName, b.route.shortName),
  );
}
