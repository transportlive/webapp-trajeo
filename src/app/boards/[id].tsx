import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api';
import { invalidateResources, useResourceFor, writeResource } from '@/api/resource';
import { ownsBoards, useKind } from '@/features/accounts/kind';
import { BoardForm } from '@/features/displays/BoardForm';
import { BoardPreview } from '@/features/displays/BoardPreview';
import { LinkPart } from '@/features/displays/LinkPart';
import { TelevisionsPart } from '@/features/displays/TelevisionsPart';
import { contentOf, draftOf, emptyDraft } from '@/features/displays/draft';
import type { Draft } from '@/features/displays/draft';
import { goBack } from '@/features/navigation';
import { strings } from '@/i18n';
import type { Board } from '@/models/board';
import type { AccountKind } from '@/models/user';
import { space } from '@/theme/tokens';
import { Button, ButtonRow, LinkButton } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { ErrorNotice, Notice, Pending } from '@/ui/States';
import { Txt } from '@/ui/Txt';

const texts = strings.screens;
const keyOf = (id: string) => `me/board/${id}`;

function DeletePart({ board }: { board: Board }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const remove = async () => {
    setBusy(true);
    try {
      await api.deleteBoard(board.id);
      invalidateResources('me/boards');
      goBack('/boards');
    } catch (caught) {
      setError(caught);
      setBusy(false);
    }
  };
  if (!asking) return <LinkButton label={texts.delete} color="danger" onPress={() => setAsking(true)} />;
  return (
    <View style={styles.ask}>
      <Txt>{texts.deleteNote}</Txt>
      {error ? <ErrorNotice error={error} /> : null}
      <ButtonRow>
        <Button label={texts.deleteConfirm} kind="danger" busy={busy} onPress={() => void remove()} />
        <Button label={strings.common.cancel} onPress={() => setAsking(false)} />
      </ButtonRow>
    </View>
  );
}

function Editor({ start, board }: { start: Draft; board: Board | null }) {
  const [draft, setDraft] = useState(start);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const change = useCallback((patch: (draft: Draft) => Partial<Draft>) => {
    setSaved(false);
    setDraft((before) => ({ ...before, ...patch(before) }));
  }, []);
  const content = contentOf(draft);
  const save = async () => {
    if (!content || busy) return;
    setBusy(true);
    setError(null);
    try {
      const body = { name: draft.name.trim(), content };
      const result = board ? await api.changeBoard(board.id, body) : await api.createBoard(body);
      writeResource(keyOf(result.id), result);
      invalidateResources('me/boards');
      if (!board) return router.replace({ pathname: '/boards/[id]', params: { id: result.id } });
      setSaved(true);
    } catch (caught) {
      setError(caught);
    }
    setBusy(false);
  };
  return (
    <>
      <BoardForm draft={draft} onChange={change} />
      <BoardPreview name={draft.name} content={content} />
      {error ? <ErrorNotice error={error} full={texts.full} /> : null}
      <View accessibilityLiveRegion="polite">{saved ? <Notice text={texts.saved} tone="ok" /> : null}</View>
      <Button label={board ? strings.common.save : texts.create} kind="primary" busy={busy} disabled={!content || !draft.name.trim()} onPress={() => void save()} />
      {board ? (
        <>
          <TelevisionsPart board={board} onChanged={(next) => writeResource(keyOf(next.id), next)} />
          <LinkPart board={board} onChanged={(next) => writeResource(keyOf(next.id), next)} />
          <DeletePart board={board} />
        </>
      ) : null}
    </>
  );
}

const mayHave = (kind: AccountKind | null, type: Draft['type']) => kind === 'administration' || (type === 'departures' && ownsBoards(kind));

function Existing({ id, kind }: { id: string; kind: AccountKind | null }) {
  const focused = useIsFocused();
  // Asked again to see which televisions are on, one that was just connected first of all.
  const resource = useResourceFor(id, keyOf, api.board, { staleMs: 0, pollMs: 15_000, enabled: focused });
  const board = resource.data;
  if (!board) return <Pending resource={resource} />;
  // Kept, but not shown any more: only the way out is left.
  if (!mayHave(kind, board.content.type)) {
    return (
      <>
        <Txt token="title">{board.name}</Txt>
        <Notice text={texts.paused} />
        <DeletePart board={board} />
      </>
    );
  }
  return <Editor key={board.id} start={draftOf(board.name, board.content)} board={board} />;
}

export default function BoardScreen() {
  const { id, type } = useLocalSearchParams<{ id: string; type?: string }>();
  const kind = useKind();
  const wanted = type === 'watch' ? 'watch' : 'departures';
  return (
    <Screen>
      {!kind || (id === 'new' && !mayHave(kind, wanted)) ? (
        <Notice text={texts.forOwners} />
      ) : id === 'new' ? (
        <Editor key="new" start={emptyDraft(wanted)} board={null} />
      ) : (
        <Existing id={id} kind={kind} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ ask: { gap: space.x2, marginTop: space.x3 } });
