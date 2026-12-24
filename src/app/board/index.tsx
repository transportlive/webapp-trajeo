import { router, useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api/endpoints';
import { session } from '@/api/session';
import type { Widget } from '@/api/types';
import { MAX_WIDGETS, boardView, isUnsupported, moveWidget, useBoard } from '@/features/board';
import { WidgetBlock, useWidgetSubject } from '@/features/board/WidgetBlock';
import { useFilm } from '@/features/film';
import { strings } from '@/i18n';
import { useResource } from '@/lib/resource';
import { useStore } from '@/lib/store';
import { space } from '@/theme/tokens';
import { Button, ButtonRow, IconButton, LinkButton } from '@/ui/Button';
import { MascotNote } from '@/ui/MascotNote';
import { Divider, ListRow } from '@/ui/Rows';
import { Screen } from '@/ui/Screen';
import { Segmented } from '@/ui/Segmented';
import { ErrorNotice, Notice, Skeleton } from '@/ui/States';
import { Txt } from '@/ui/Txt';
import { ArrowDown, ArrowUp, X } from '@/ui/icons';

function SignedOut() {
  const film = useFilm();
  return (
    <Screen>
      <MascotNote>
        <Txt token="heading">{strings.board.signedOut}</Txt>
      </MascotNote>
      <View style={styles.list}>
        {strings.board.signedOutList.map((text) => (
          <View key={text}>
            <ListRow title={text} />
            <Divider />
          </View>
        ))}
      </View>
      <Txt color="inkSecondary" style={styles.block}>
        {strings.board.signedOutFree(film !== 'none')}
      </Txt>
      <View style={styles.block}>
        <ButtonRow>
          <Button label={strings.profile.signIn} onPress={() => router.push('/account/sign-in')} />
          <Button label={strings.profile.register} onPress={() => router.push('/account/register')} />
        </ButtonRow>
      </View>
    </Screen>
  );
}

function EditRow({ widget, first, last, onMove, onRemove }: {
  widget: Widget;
  first: boolean;
  last: boolean;
  onMove: (delta: 1 | -1) => void;
  onRemove: () => void;
}) {
  const subject = useWidgetSubject(widget);
  const [title] = strings.board.types[widget.type] ?? [widget.type];
  const name = [title, subject].filter(Boolean).join(', ');
  return (
    <View style={styles.edit}>
      <View style={styles.grow}>
        <ListRow title={title} detail={subject} />
      </View>
      <IconButton label={strings.board.up(name)} icon={ArrowUp} disabled={first} color={first ? 'lineControl' : 'ink'} onPress={() => onMove(-1)} />
      <IconButton label={strings.board.down(name)} icon={ArrowDown} disabled={last} color={last ? 'lineControl' : 'ink'} onPress={() => onMove(1)} />
      <IconButton label={strings.board.remove(name)} icon={X} onPress={onRemove} />
    </View>
  );
}

export default function BoardScreen() {
  const status = useStore(session, (state) => state.status);
  const period = useStore(boardView, (state) => state.period);
  const board = useBoard();
  const data = useResource(status === 'signedIn' ? `me/board-data/${period}` : null, (signal) => api.dashboardData(period, signal), { staleMs: 120_000 });
  const [editing, setEditing] = useState(false);
  /** Shown at once; the server follows. */
  const [draft, setDraft] = useState<Widget[] | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  const [undo, setUndo] = useState<{ widgets: Widget[]; title: string } | null>(null);

  const focused = useIsFocused();
  const ids = board.widgets?.map((widget) => widget.id).sort().join();
  const { refresh } = data;
  // Back from the page that added a block, or changed a zone: the figures follow.
  useEffect(() => {
    if (focused && ids !== undefined) refresh(false);
  }, [focused, ids, refresh]);

  if (status === 'unknown') {
    return (
      <Screen>
        <Skeleton />
      </Screen>
    );
  }
  if (status !== 'signedIn') return <SignedOut />;
  if (board.unsupported || isUnsupported(data.error)) {
    return (
      <Screen>
        <Notice text={strings.board.unsupported} />
      </Screen>
    );
  }

  const widgets = draft ?? board.widgets;
  const save = async (next: Widget[]) => {
    setDraft(next);
    setFailure(null);
    try {
      await board.save(next);
    } catch (error) {
      setFailure(error);
    }
    setDraft((last) => (last === next ? null : last));
  };
  const results = new Map(data.data?.widgets.map((item) => [item.id, item]));

  return (
    <Screen>
      {data.data?.demo ? <Notice text={strings.stats.demo} /> : null}
      <Segmented
        label={strings.board.period}
        value={period}
        onChange={(value) => boardView.set({ period: value })}
        options={(['7d', '30d', '12m'] as const).map((value) => ({ value, label: strings.board.periods[value] }))}
      />
      {board.error && !widgets ? <ErrorNotice error={board.error} onRetry={board.refresh} /> : null}
      {failure ? <ErrorNotice error={failure} /> : null}
      {undo ? (
        <Notice
          text={strings.board.removed(undo.title)}
          action={strings.following.undo}
          onAction={() => {
            void save(undo.widgets);
            setUndo(null);
          }}
        />
      ) : null}
      {widgets && widgets.length > 0 ? (
        <View style={styles.right}>
          <LinkButton label={editing ? strings.board.done : strings.board.edit} onPress={() => setEditing(!editing)} />
        </View>
      ) : null}
      {!widgets && !board.error ? <Skeleton lines={5} /> : null}
      {widgets?.length === 0 ? (
        <MascotNote>
          <Txt>{strings.board.empty}</Txt>
        </MascotNote>
      ) : null}
      {data.waiting ? <Notice text={strings.errors.waiting} /> : null}
      {data.error && !data.waiting && widgets?.length ? <ErrorNotice error={data.error} onRetry={data.refresh} /> : null}
      {widgets?.map((widget, index) => (
        <View key={widget.id}>
          {editing ? (
            <EditRow
              widget={widget}
              first={index === 0}
              last={index === widgets.length - 1}
              onMove={(delta) => void save(moveWidget(widgets, widget.id, delta))}
              onRemove={() => {
                setUndo({ widgets, title: strings.board.types[widget.type]?.[0] ?? widget.type });
                void save(widgets.filter((other) => other.id !== widget.id));
              }}
            />
          ) : (
            <WidgetBlock widget={widget} result={results.get(widget.id)} period={period} loading={data.loading} />
          )}
          <Divider />
        </View>
      ))}
      {widgets ? (
        widgets.length >= MAX_WIDGETS ? (
          <Notice text={strings.board.full} />
        ) : (
          <Button label={strings.board.add} kind={widgets.length ? 'secondary' : 'primary'} onPress={() => router.push('/board/add')} style={styles.block} />
        )
      ) : null}
      <View style={styles.list}>
        <Divider />
        <ListRow title={strings.board.places} onPress={() => router.push('/board/places')} />
        <Divider />
      </View>
      <Txt token="meta" color="inkSecondary" style={styles.block}>
        {`${strings.stats.method} ${strings.board.privacy}`}
      </Txt>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { marginTop: space.x5 },
  block: { marginTop: space.x4 },
  right: { flexDirection: 'row', justifyContent: 'flex-end' },
  edit: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center' },
  // The buttons go under the name when both no longer fit.
  grow: { flexGrow: 1, flexShrink: 1, flexBasis: 140 },
});
