import { router } from 'expo-router';
import { useFilm } from '@/features/film';
import { LinkButton } from '@/ui/Button';

/** Way to the past of a line. Absent when the service does not show it. */
export function PastLink({ label, routeId }: { label: string; routeId: string }) {
  const film = useFilm();
  if (film === null || film === 'none') return null;
  return <LinkButton label={label} onPress={() => router.push({ pathname: '/past', params: { route: routeId } })} />;
}
