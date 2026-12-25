import { api } from '@/api';
import { ApiError } from '@/api/client';
import type { Alert } from '@/models/alert';
import type { Disruption } from '@/models/disruption';

/** The most the server gives at once. */
const PAGE = 500;
const MAX_ROUTES = 50;

const isMissing = (error: unknown) => error instanceof ApiError && error.status === 404;

/** The whole list, page after page until there is no more: the filters and the count need all of it. */
export async function loadAlerts(state: 'active' | 'upcoming' | 'all', signal: AbortSignal, isLast?: (page: Alert[]) => boolean): Promise<Alert[]> {
  const items: Alert[] = [];
  let cursor: string | undefined;
  do {
    const page = await api.alerts({ state, cursor, limit: PAGE }, signal);
    items.push(...page.items);
    // A page without anything could only be followed by itself.
    if (!page.items.length || isLast?.(page.items)) break;
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  // The list may move between two pages.
  return [...new Map(items.map((alert) => [alert.id, alert])).values()];
}

/** Null when the operator has withdrawn it. */
export async function findAlert(id: string, signal: AbortSignal): Promise<Alert | null> {
  try {
    return await api.alert(id, signal);
  } catch (error) {
    if (!isMissing(error)) throw error;
  }
  // Withdrawn, or a server that does not give one alert alone.
  const isIt = (alert: Alert) => alert.id === id;
  return (await loadAlerts('all', signal, (page) => page.some(isIt))).find(isIt) ?? null;
}

/** Null on a server that does not count them: the lines are then unknown, not calm. */
export async function loadDisruptions(routeIds: string[], signal: AbortSignal): Promise<Map<string, Disruption> | null> {
  const parts: string[][] = [];
  for (let at = 0; at < routeIds.length; at += MAX_ROUTES) parts.push(routeIds.slice(at, at + MAX_ROUTES));
  try {
    const answers = await Promise.all(parts.map((part) => api.disruptions(part, signal)));
    return new Map(answers.flatMap(({ items }) => items).map((item) => [item.routeId, item]));
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}
