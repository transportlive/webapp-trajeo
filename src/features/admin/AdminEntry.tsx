import { router, useIsFocused } from 'expo-router';
import { api } from '@/api';
import { useResource } from '@/api/resource';
import { strings } from '@/i18n';
import { ListRow } from '@/ui/Rows';

/** How many administrations wait for an answer: no e-mail tells the admin. */
export function useWaitingRequests() {
  const focused = useIsFocused();
  const { data } = useResource('me/admin/waiting', (signal) => api.administrationRequests({ state: 'new', limit: 1 }, signal), { staleMs: 60_000, enabled: focused });
  return data ? strings.admin.waiting(data.waiting) : null;
}

export function AdminEntry() {
  const waiting = useWaitingRequests();
  return <ListRow title={strings.admin.entry} detail={waiting} onPress={() => router.push('/admin')} />;
}
