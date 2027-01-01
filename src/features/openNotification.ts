import { router } from 'expo-router';
import { openLine, openStop } from '@/features/navigation';

/** Opens what a notification is about. Its data comes from outside: anything else is ignored. */
export function openNotification(data: unknown) {
  const { type, alertId, routeId, stopId } = (data ?? {}) as Record<string, unknown>;
  if (type === 'commute' && typeof alertId === 'string') router.push({ pathname: '/board/alerts/[id]', params: { id: alertId } });
  else if (typeof routeId === 'string') openLine(routeId);
  else if (typeof stopId === 'string') openStop(stopId);
}
