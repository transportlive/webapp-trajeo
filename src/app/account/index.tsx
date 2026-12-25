import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api';
import { session } from '@/api/session';
import { AddressState } from '@/features/accounts/AddressState';
import { ownsBoards, useKind, wrongPassword } from '@/features/accounts/kind';
import { forgetAccount, renewPassword, signOutHere } from '@/features/account';
import { useMailEnabled } from '@/features/config';
import { push } from '@/features/push';
import { openInTabs } from '@/features/navigation';
import { strings } from '@/i18n';
import { saveTextFile } from '@/lib/saveFile';
import { useStore } from '@/lib/store';
import { formatDate } from '@/lib/time';
import { space } from '@/theme/tokens';
import { Button, LinkButton } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { ListRow, SectionTitle } from '@/ui/Rows';
import { Screen } from '@/ui/Screen';
import { ErrorNotice, Notice } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

type Task = 'name' | 'email' | 'password' | 'export' | 'delete' | 'signOut';

export default function AccountScreen() {
  const user = useStore(session, (state) => state.user);
  const kind = useKind();
  const mailEnabled = useMailEnabled();
  const [name, setName] = useState(user?.displayName ?? '');
  const [email, setEmail] = useState('');
  const [emailPassword, setEmailPassword] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState<Task | null>(null);
  const [result, setResult] = useState<{ task: Task; error: unknown; text?: string } | null>(null);
  const [confirming, setConfirming] = useState(false);

  if (!user) {
    return (
      <Screen>
        <Notice text={strings.account.signedOut} />
        <Button label={strings.profile.signIn} kind="primary" onPress={() => router.replace('/account/sign-in')} />
      </Screen>
    );
  }

  const run = async (task: Task, action: () => Promise<string | void>) => {
    setBusy(task);
    setResult(null);
    try {
      const text = await action();
      setResult({ task, error: null, text: text ?? undefined });
    } catch (error) {
      setResult({ task, error });
    }
    setBusy(null);
  };
  const outcome = (task: Task) =>
    result?.task !== task ? null : result.error ? wrongPassword(result.error) ? <Notice text={strings.account.wrongPassword} tone="danger" /> : <ErrorNotice error={result.error} /> : result.text ? <Notice text={result.text} tone="ok" /> : null;

  return (
    <Screen>
      {user.email ? <Txt token="bodyStrong">{user.email}</Txt> : null}
      <AddressState user={user} />
      <Meta>
        {strings.account.since(formatDate(user.createdAt))}
      </Meta>
      {/* Asked by the commands of the server, and by who answers a request about an account. */}
      <Meta selectable>{strings.account.number(user.id)}</Meta>

      <ListRow title={strings.board.open} detail={strings.board.openDetail} onPress={() => router.push('/board')} />
      <ListRow title={strings.kinds.title} detail={strings.kinds.names[kind ?? 'user']} onPress={() => router.push('/account/kind')} />
      {ownsBoards(kind) ? <ListRow title={strings.screens.entry} detail={strings.screens.entryDetail} onPress={() => router.push('/boards')} /> : null}
      <ListRow title={strings.developers.entry} detail={strings.developers.entryDetail} onPress={() => router.push('/developers')} />

      <SectionTitle>{strings.account.changeName}</SectionTitle>
      <Field label={strings.account.displayName} hint={strings.account.displayNameHint} value={name} onChangeText={setName} maxLength={30} />
      {outcome('name')}
      <Button
        label={strings.common.save}
        busy={busy === 'name'}
        disabled={name.trim().length < 2 || name.trim() === user.displayName}
        onPress={() =>
          void run('name', async () => {
            session.set({ user: await api.updateMe({ displayName: name.trim() }) });
            return strings.account.saved;
          })
        }
      />

      <SectionTitle>{strings.account.changeEmail}</SectionTitle>
      <Field
        label={strings.account.newEmail}
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        inputMode="email"
        autoCorrect={false}
      />
      <Field label={strings.account.currentPassword} value={emailPassword} onChangeText={setEmailPassword} secureTextEntry autoComplete="current-password" />
      {outcome('email')}
      <Button
        label={strings.common.save}
        busy={busy === 'email'}
        disabled={!email.includes('@') || email.trim() === user.email || !emailPassword}
        onPress={() =>
          void run('email', async () => {
            session.set({ user: await api.updateMe({ email: email.trim(), currentPassword: emailPassword }) });
            setEmail('');
            setEmailPassword('');
            return mailEnabled ? strings.mail.emailSaved : strings.account.saved;
          })
        }
      />

      <SectionTitle>{strings.account.changePassword}</SectionTitle>
      <Field label={strings.account.currentPassword} value={currentPassword} onChangeText={setCurrentPassword} secureTextEntry autoComplete="current-password" />
      <Field
        label={strings.account.newPassword}
        hint={strings.account.passwordHint}
        value={newPassword}
        onChangeText={setNewPassword}
        secureTextEntry
        autoComplete="new-password"
      />
      {outcome('password')}
      <Button
        label={strings.common.save}
        busy={busy === 'password'}
        disabled={!currentPassword || newPassword.length < 10}
        onPress={() =>
          void run('password', async () => {
            await renewPassword(currentPassword, newPassword);
            setCurrentPassword('');
            setNewPassword('');
            return strings.account.passwordSaved;
          })
        }
      />

      <SectionTitle>{strings.account.export}</SectionTitle>
      <Txt color="inkSecondary" style={styles.note}>
        {strings.account.exportNote}
      </Txt>
      {outcome('export')}
      <Button
        label={strings.account.export}
        busy={busy === 'export'}
        onPress={() =>
          void run('export', async () => {
            await saveTextFile('mes-donnees.json', await api.exportMe());
            return strings.account.exported;
          })
        }
      />

      <View style={styles.signOut}>
        <Button label={strings.account.signOut} busy={busy === 'signOut'} onPress={() => void run('signOut', async () => {
          await signOutHere();
          openInTabs('/following');
        })} />
      </View>

      {confirming ? (
        <View>
          <SectionTitle>{strings.account.deleteTitle}</SectionTitle>
          <Txt style={styles.note}>{strings.account.deleteNote}</Txt>
          <Field label={strings.account.currentPassword} value={deletePassword} onChangeText={setDeletePassword} secureTextEntry autoComplete="current-password" />
          {outcome('delete')}
          <View style={styles.stack}>
            <Button
              label={strings.account.deleteConfirm}
              kind="danger"
              busy={busy === 'delete'}
              disabled={!deletePassword}
              onPress={() =>
                void run('delete', async () => {
                  await api.deleteMe(deletePassword);
                  // The server forgot this device with the account.
                  push.set({ token: null });
                  await forgetAccount();
                  openInTabs('/following');
                })
              }
            />
            <Button label={strings.common.cancel} onPress={() => {
              setConfirming(false);
              setDeletePassword('');
            }} />
          </View>
        </View>
      ) : (
        <LinkButton label={strings.account.delete} color="danger" onPress={() => setConfirming(true)} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  note: { marginBottom: space.x3 },
  signOut: { marginTop: space.x6 },
  stack: { gap: space.x2 },
});
