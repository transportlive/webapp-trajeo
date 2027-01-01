import { Stack } from 'expo-router';
import type { ReactNode } from 'react';
import { session } from '@/api/session';
import { strings } from '@/i18n';
import { useStore } from '@/lib/store';
import { NotFound } from '@/ui/NotFound';
import { Screen } from '@/ui/Screen';
import { Txt } from '@/ui/Txt';

/** For anyone else this address does not exist, not even by its title. The server refuses them too. */
export function ForAdmins({ title, children }: { title: string; children: ReactNode }) {
  const { status, user } = useStore(session, (state) => state);
  if (status === 'unknown') {
    return (
      <Screen>
        <Txt color="inkSecondary">{strings.common.loading}</Txt>
      </Screen>
    );
  }
  if (status !== 'signedIn' || user?.kind !== 'admin') return <NotFound />;
  return (
    <>
      <Stack.Screen options={{ title }} />
      <Screen>{children}</Screen>
    </>
  );
}
