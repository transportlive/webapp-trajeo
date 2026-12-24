import { router } from 'expo-router';
import { useCarrier } from '@/features/carriers';
import { useFilm } from '@/features/film';
import { useRoute } from '@/features/network';
import { LinkButton } from '@/ui/Button';

/** Way to the past of a line. Absent when the service does not show it, or never records this carrier. */
export function PastLink({ label, routeId }: { label: string; routeId: string }) {
  const film = useFilm();
  const carrier = useCarrier(useRoute(routeId)?.carrierId);
  if (carrier?.capabilities.positions === 'estimated') return null;
  if (film === null || film === 'none') return null;
  return <LinkButton label={label} onPress={() => router.push({ pathname: '/past', params: { route: routeId } })} />;
}
