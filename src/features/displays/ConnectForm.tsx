import { useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { api } from '@/api';
import { invalidateResources } from '@/api/resource';
import { strings } from '@/i18n';
import { isCode, readCode } from '@/lib/televisionCode';
import type { Board } from '@/models/board';
import type { FoundTelevision } from '@/models/television';
import { edge, radius, size, space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { Button, ButtonRow } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { Pressy } from '@/ui/Pressy';
import { ErrorNotice, Notice } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';
import { CodeTiles } from './CodeTiles';
import { spokenAddress } from './page';

const texts = strings.televisions;

function BoardChoice({ boards, value, onChange }: { boards: Board[]; value: string | null; onChange: (id: string) => void }) {
  const palette = usePalette();
  return (
    <View role="radiogroup" accessibilityLabel={texts.board} style={styles.choice}>
      <Txt token="label">{texts.board}</Txt>
      {boards.map(({ id, name }) => {
        const selected = id === value;
        return (
          <Pressy
            key={id}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            aria-checked={selected}
            accessibilityLabel={name}
            onPress={() => onChange(id)}
            style={[styles.option, { borderColor: selected ? palette.accent : palette.lineControl, backgroundColor: selected ? palette.accentSoft : palette.raised }]}
          >
            <View style={[styles.dot, { borderColor: selected ? palette.accent : palette.lineControl }]}>{selected ? <View style={[styles.mark, { backgroundColor: palette.accent }]} /> : null}</View>
            <Txt token={selected ? 'bodyStrong' : 'body'} style={styles.name}>
              {name}
            </Txt>
          </Pressy>
        );
      })}
    </View>
  );
}

interface Checked {
  found: FoundTelevision;
  board: Board;
  name: string;
}

/** Nothing is connected before this page: it shows which code, which board, and what follows. */
function Confirm({ checked: { found, board, name }, busy, error, onConfirm, onCancel }: { checked: Checked; busy: boolean; error: unknown; onConfirm: () => void; onCancel: () => void }) {
  const palette = usePalette();
  const { width } = useWindowDimensions();
  // Eight tiles and their gaps, on the narrowest phone too.
  const tile = Math.min(56, (Math.min(width, size.column) - 2 * edge) / 9.2);
  return (
    <View style={styles.part}>
      <Txt token="title" heading>
        {texts.check}
      </Txt>
      <CodeTiles code={found.code} label={strings.television.spoken(found.code)} size={tile} palette={palette} />
      <Txt>{texts.checkNote}</Txt>
      {found.sameNetwork ? null : <Notice text={texts.otherNetwork} />}
      <Txt>{texts.what(name, board.name)}</Txt>
      {error ? <ErrorNotice error={error} full={texts.full} /> : null}
      <ButtonRow>
        <Button label={texts.confirm} kind="primary" busy={busy} onPress={onConfirm} />
        <Button label={strings.common.cancel} disabled={busy} onPress={onCancel} />
      </ButtonRow>
    </View>
  );
}

/** From the code on the television to its board. `boards`: those that the account may show. */
export function ConnectForm({ boards, wanted, onSee }: { boards: Board[]; wanted: string | null; onSee: (board: Board) => void }) {
  const [typed, setTyped] = useState('');
  const [boardId, setBoardId] = useState(() => boards.find(({ id }) => id === wanted)?.id ?? (boards.length === 1 ? boards[0].id : null));
  const [name, setName] = useState(() => texts.defaultName(boards.reduce((sum, { televisions }) => sum + televisions.length, 0) + 1));
  const [checked, setChecked] = useState<Checked | null>(null);
  const [done, setDone] = useState<Checked | null>(null);
  const [wrong, setWrong] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const board = boards.find(({ id }) => id === boardId);
  const run = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (caught) {
      setError(caught);
    }
    setBusy(false);
  };
  const look = () => {
    const code = readCode(typed);
    setWrong(!isCode(code));
    if (!isCode(code) || !board || !name.trim()) return;
    void run(async () => setChecked({ found: await api.findTelevision(code), board, name: name.trim() }));
  };
  const connect = ({ found, board: chosen, name: given }: Checked) =>
    run(async () => {
      await api.connectTelevision(chosen.id, { code: found.code, name: given });
      invalidateResources('me/board');
      setDone(checked);
      setChecked(null);
      setTyped('');
    });
  if (done) {
    return (
      <View style={styles.part}>
        <Notice text={texts.done(done.name, done.board.name)} tone="ok" />
        <ButtonRow>
          <Button label={texts.see} kind="primary" onPress={() => onSee(done.board)} />
          <Button
            label={texts.another}
            onPress={() => {
              setDone(null);
              setName('');
            }}
          />
        </ButtonRow>
      </View>
    );
  }
  if (checked) {
    const cancel = () => {
      setChecked(null);
      setError(null);
    };
    return <Confirm checked={checked} busy={busy} error={error} onConfirm={() => void connect(checked)} onCancel={cancel} />;
  }
  return (
    <View>
      <Meta style={styles.how}>{texts.how(spokenAddress('/tv'))}</Meta>
      <Field
        label={texts.code}
        hint={texts.codeHint}
        error={wrong ? texts.codeWrong : null}
        value={typed}
        onChangeText={(text) => {
          setTyped(text);
          setWrong(false);
        }}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        spellCheck={false}
        maxLength={20}
        onSubmitEditing={look}
      />
      <BoardChoice boards={boards} value={boardId} onChange={setBoardId} />
      <Field label={texts.name} hint={texts.nameHint} value={name} onChangeText={setName} maxLength={60} onSubmitEditing={look} />
      {error ? <ErrorNotice error={error} /> : null}
      <Button label={texts.next} kind="primary" busy={busy} disabled={!typed.trim() || !board || !name.trim()} onPress={look} />
    </View>
  );
}

const styles = StyleSheet.create({
  part: { gap: space.x4 },
  how: { marginBottom: space.x4 },
  choice: { gap: space.x2, marginBottom: space.x4 },
  option: { minHeight: size.touch, flexDirection: 'row', alignItems: 'center', gap: space.x3, borderWidth: 1, borderRadius: radius.control, paddingHorizontal: space.x3, paddingVertical: space.x2 },
  dot: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  mark: { width: 10, height: 10, borderRadius: 5 },
  name: { flexShrink: 1 },
});
