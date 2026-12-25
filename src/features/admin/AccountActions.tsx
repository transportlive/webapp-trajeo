import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api';
import type { Act } from '@/api/admin';
import { wrongPassword } from '@/features/accounts/kind';
import { strings } from '@/i18n';
import type { AccountDetail, AccountSummary } from '@/models/admin';
import type { AccountKind } from '@/models/user';
import { space } from '@/theme/tokens';
import { Button, ButtonRow } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { SectionTitle } from '@/ui/Rows';
import { Segmented } from '@/ui/Segmented';
import { ErrorNotice, Notice } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

const texts = strings.admin;
/** There is no word for the last one: an admin is made on the server only. */
const GIVEN: AccountKind[] = ['user', 'merchant', 'administration'];
type Task = 'kind' | 'suspend' | 'delete';

/** A reason and the password of the admin, for each act that takes something from somebody. */
function ActForm({ note, danger, ready = true, act, onDone, onCancel, children }: {
  note?: string;
  danger?: boolean;
  ready?: boolean;
  act: (act: Act) => Promise<void>;
  onDone: () => void;
  onCancel: () => void;
  children?: React.ReactNode;
}) {
  const [reason, setReason] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      await act({ reason: reason.trim(), currentPassword: password });
      onDone();
    } catch (caught) {
      setError(caught);
      setPassword('');
      setBusy(false);
    }
  };
  return (
    <View style={styles.form}>
      {note ? <Txt>{note}</Txt> : null}
      {children}
      <Field label={texts.reason} hint={texts.reasonHint} value={reason} onChangeText={setReason} maxLength={500} multiline />
      <Field label={texts.confirmPassword} value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" />
      {error ? wrongPassword(error) ? <Notice text={strings.account.wrongPassword} tone="danger" /> : <ErrorNotice error={error} /> : null}
      <ButtonRow>
        <Button label={texts.confirm} kind={danger ? 'danger' : 'primary'} busy={busy} disabled={!ready || !reason.trim() || !password} onPress={() => void run()} />
        <Button label={strings.common.cancel} onPress={onCancel} />
      </ButtonRow>
    </View>
  );
}

export function AccountActions({ account, onChanged, onDeleted }: { account: AccountSummary; onChanged: (detail: AccountDetail) => void; onDeleted: () => void }) {
  const [task, setTask] = useState<Task | null>(null);
  const [kind, setKind] = useState(account.kind);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [done, setDone] = useState(false);
  const finish = () => {
    setTask(null);
    setDone(true);
  };
  const open = (next: Task) => {
    setTask(next);
    setDone(false);
    setError(null);
  };
  const cancel = () => setTask(null);
  const reactivate = async () => {
    setBusy(true);
    setError(null);
    try {
      onChanged(await api.reactivateAccount(account.id));
      finish();
    } catch (caught) {
      setError(caught);
    }
    setBusy(false);
  };
  const { id } = account;
  if (account.kind === 'admin') return <Meta>{texts.adminHere}</Meta>;
  return (
    <>
      <View accessibilityLiveRegion="polite">{done ? <Notice text={texts.done} tone="ok" /> : null}</View>
      {error ? <ErrorNotice error={error} /> : null}
      {task === null ? (
        <View style={styles.form}>
          {account.suspendedAt === null ? null : <Meta>{texts.reactivateNote}</Meta>}
          <ButtonRow>
            <Button label={texts.changeKind} onPress={() => open('kind')} />
            {account.suspendedAt === null ? <Button label={texts.suspend} onPress={() => open('suspend')} /> : <Button label={texts.reactivate} busy={busy} onPress={() => void reactivate()} />}
            <Button label={texts.delete} kind="danger" onPress={() => open('delete')} />
          </ButtonRow>
        </View>
      ) : null}
      {task === 'kind' ? (
        <>
          <SectionTitle>{texts.changeKind}</SectionTitle>
          <ActForm ready={kind !== account.kind} act={async (act) => onChanged(await api.changeAccountKind(id, { ...act, kind }))} onDone={finish} onCancel={cancel}>
            <Segmented label={texts.changeKind} value={kind} options={GIVEN.map((value) => ({ value, label: strings.kinds.names[value] }))} onChange={setKind} />
          </ActForm>
        </>
      ) : null}
      {task === 'suspend' ? (
        <>
          <SectionTitle>{texts.suspend}</SectionTitle>
          <ActForm note={texts.suspendNote} danger act={async (act) => onChanged(await api.suspendAccount(id, act))} onDone={finish} onCancel={cancel} />
        </>
      ) : null}
      {task === 'delete' ? (
        <>
          <SectionTitle>{texts.delete}</SectionTitle>
          <ActForm note={texts.deleteNote} danger act={(act) => api.deleteAccount(id, act)} onDone={onDeleted} onCancel={cancel} />
        </>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({ form: { gap: space.x3, marginVertical: space.x3 } });
