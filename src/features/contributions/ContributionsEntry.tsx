import { router, useIsFocused } from 'expo-router';
import { api } from '@/api';
import { useResource } from '@/api/resource';
import { strings } from '@/i18n';
import { ListRow } from '@/ui/Rows';

/** For moderators, in the profile. There is no e-mail nor notification: this count is what tells them. */
export function ContributionsEntry() {
  const focused = useIsFocused();
  const { data } = useResource('me/contributions/waiting', (signal) => api.contributions({ state: 'new', limit: 1 }, signal), { staleMs: 60_000, enabled: focused });
  return <ListRow title={strings.contributions.entry} detail={data ? strings.contributions.waiting(data.waiting) : null} onPress={() => router.push('/moderation')} />;
}
