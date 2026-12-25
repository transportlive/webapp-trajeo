import { router, useLocalSearchParams } from 'expo-router';
import { api } from '@/api';
import { useResource } from '@/api/resource';
import { ownsBoards, useKind } from '@/features/accounts/kind';
import { ConnectForm } from '@/features/displays/ConnectForm';
import { strings } from '@/i18n';
import { Button, LinkButton } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { Notice, Pending } from '@/ui/States';
import { Txt } from '@/ui/Txt';

const texts = strings.televisions;

function Connect({ wanted }: { wanted: string | null }) {
  const list = useResource('me/boards', api.boards, { staleMs: 0 });
  if (!list.data) return <Pending resource={list} />;
  // Those above the limit of the account are not shown on any screen.
  const boards = list.data.items.slice(0, list.data.limit);
  if (!boards.length) return <Notice text={texts.noBoard} action={strings.screens.newDepartures} onAction={() => router.push({ pathname: '/boards/[id]', params: { id: 'new' } })} />;
  return <ConnectForm boards={boards} wanted={wanted} onSee={({ id }) => router.dismissTo({ pathname: '/boards/[id]', params: { id } })} />;
}

/** Where the QR code of a television leads, and the button of a board. */
export default function ConnectScreen() {
  const { board } = useLocalSearchParams<{ board?: string }>();
  const kind = useKind();
  return (
    <Screen>
      {ownsBoards(kind) ? (
        <Connect wanted={board ?? null} />
      ) : kind ? (
        <>
          <Notice text={strings.screens.forOwners} />
          <LinkButton label={strings.kinds.title} onPress={() => router.push('/account/kind')} />
        </>
      ) : (
        <>
          <Txt>{strings.television.signIn}</Txt>
          <Button label={strings.profile.signIn} kind="primary" onPress={() => router.push('/account/sign-in')} />
        </>
      )}
    </Screen>
  );
}
