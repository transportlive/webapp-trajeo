import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api';
import { strings } from '@/i18n';
import type { Contribution, ContributionState } from '@/models/contribution';
import { space } from '@/theme/tokens';
import { Button, ButtonRow, LinkButton } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { SectionTitle } from '@/ui/Rows';
import { Segmented } from '@/ui/Segmented';
import { ErrorNotice } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

const texts = strings.contributions;
const NOTE_LENGTH = 2000;
const STATES: ContributionState[] = ['new', 'answered', 'accepted', 'refused'];

/** State, note and deletion. */
export function ContributionActions({ contribution, onChanged, onDeleted }: {
  contribution: Contribution;
  onChanged: (contribution: Contribution) => void;
  onDeleted: () => void;
}) {
  const [note, setNote] = useState(contribution.note);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState<'state' | 'note' | 'delete' | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const run = async <T,>(what: typeof busy, work: () => Promise<T>, done: (result: T) => void) => {
    if (busy) return;
    setBusy(what);
    setSaved(false);
    setError(null);
    try {
      done(await work());
    } catch (reason) {
      setError(reason);
    }
    setBusy(null);
  };
  const change = (what: 'state' | 'note', body: { state?: ContributionState; note?: string }) =>
    run(what, () => api.changeContribution(contribution.id, body), (result) => {
      setSaved(true);
      onChanged(result);
    });
  return (
    <>
      <SectionTitle>{texts.state}</SectionTitle>
      <Segmented
        label={texts.state}
        value={contribution.state}
        options={STATES.map((value) => ({ value, label: texts.states[value] }))}
        onChange={(state) => {
          if (state !== contribution.state) void change('state', { state });
        }}
      />
      <View style={styles.note}>
        <Field label={texts.note} hint={texts.noteHint} value={note} onChangeText={setNote} multiline maxLength={NOTE_LENGTH} />
        <Button label={texts.saveNote} busy={busy === 'note'} disabled={note.trim() === contribution.note} onPress={() => void change('note', { note })} />
      </View>
      <View accessibilityLiveRegion="polite">{saved ? <Meta color="ok">{texts.saved}</Meta> : null}</View>
      {error ? <ErrorNotice error={error} /> : null}
      {asking ? (
        <View style={styles.ask}>
          <Txt>{texts.deleteNote}</Txt>
          <ButtonRow>
            <Button label={texts.deleteConfirm} kind="danger" busy={busy === 'delete'} onPress={() => void run('delete', () => api.deleteContribution(contribution.id), onDeleted)} />
            <Button label={strings.common.cancel} onPress={() => setAsking(false)} />
          </ButtonRow>
        </View>
      ) : (
        <LinkButton label={texts.delete} color="danger" onPress={() => setAsking(true)} />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  note: { marginTop: space.x4 },
  ask: { gap: space.x2, marginTop: space.x3 },
});
