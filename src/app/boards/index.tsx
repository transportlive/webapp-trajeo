import { router, useIsFocused } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api';
import { useResource } from '@/api/resource';
import { ownsBoards, useKind } from '@/features/accounts/kind';
import { ConnectLink } from '@/features/displays/TelevisionsPart';
import { spokenAddress } from '@/features/displays/page';
import { strings } from '@/i18n';
import { formatIsoDay } from '@/lib/time';
import type { Board } from '@/models/board';
import { space } from '@/theme/tokens';
import { Button, ButtonRow, LinkButton } from '@/ui/Button';
import { Divided, ListRow } from '@/ui/Rows';
import { Screen } from '@/ui/Screen';
import { Notice, Pending } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

const texts = strings.screens;

/** The televisions first; the link when it is the only way in. */
function stateOf({ link, televisions }: Board) {
  if (!televisions.length) return linkState(link);
  const on = televisions.filter((television) => television.on).length + (link?.on ? 1 : 0);
  return on ? texts.on : strings.televisions.count(televisions.length);
}
const linkState = (link: Board['link']) => (!link ? texts.noLink : link.on ? texts.on : texts.lastUsed(link.lastUsedDate && formatIsoDay(link.lastUsedDate)));

function Boards({ allowed, watch }: { allowed: boolean; watch: boolean }) {
  const focused = useIsFocused();
  // Asked again on the way back from a board, and to see which screens are on.
  const list = useResource('me/boards', api.boards, { staleMs: 0, pollMs: 60_000, enabled: focused });
  const { items, limit = 0 } = list.data ?? {};
  const full = items !== undefined && items.length >= limit;
  return (
    <>
      <Pending resource={list} lines={3} />
      {items && allowed ? <Txt token="bodyStrong">{items.length ? texts.count(items.length, limit) : texts.none}</Txt> : null}
      {items?.length && !allowed ? <Notice text={texts.paused} /> : null}
      {items?.map((board, index) => (
        <Divided key={board.id}>
          <ListRow
            title={board.name}
            detail={[texts.types[board.content.type], allowed && index >= limit ? texts.tooMany(limit) : stateOf(board)].join(' · ')}
            onPress={() => router.push({ pathname: '/boards/[id]', params: { id: board.id } })}
          />
        </Divided>
      ))}
      {items?.length && allowed ? <ConnectLink /> : null}
      {items && allowed ? (
        full ? (
          <Notice text={texts.full} />
        ) : (
          <View style={styles.new}>
            <ButtonRow>
              <Button label={texts.newDepartures} kind="primary" onPress={() => router.push({ pathname: '/boards/[id]', params: { id: 'new' } })} />
              {watch ? <Button label={texts.newWatch} kind="primary" onPress={() => router.push({ pathname: '/boards/[id]', params: { id: 'new', type: 'watch' } })} /> : null}
            </ButtonRow>
          </View>
        )
      ) : null}
    </>
  );
}

export default function BoardsScreen() {
  const kind = useKind();
  const allowed = ownsBoards(kind);
  return (
    <Screen>
      <Txt style={styles.intro}>{texts.intro}</Txt>
      {allowed ? null : <Notice text={texts.forOwners} />}
      {kind ? <Boards allowed={allowed} watch={kind === 'administration'} /> : <Button label={strings.profile.signIn} kind="primary" onPress={() => router.push('/account/sign-in')} />}
      {allowed ? <Meta style={styles.intro}>{strings.televisions.how(spokenAddress('/tv'))}</Meta> : kind ? <LinkButton label={strings.kinds.title} onPress={() => router.push('/account/kind')} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({ intro: { marginVertical: space.x3 }, new: { marginTop: space.x4 } });
