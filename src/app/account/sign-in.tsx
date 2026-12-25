import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, View } from 'react-native';
import { signIn } from '@/api/session';
import { afterSignIn } from '@/features/account';
import { LanguageChoice } from '@/features/LanguageChoice';
import { goBack } from '@/features/navigation';
import { strings } from '@/i18n';
import { useDraft } from '@/lib/draft';
import { space } from '@/theme/tokens';
import { Button, LinkButton } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { Screen } from '@/ui/Screen';
import { ErrorNotice } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

export default function SignInScreen() {
  const [email, setEmail] = useDraft('account/email');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const ready = email.includes('@') && password.length > 0;

  const submit = async () => {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      await signIn(email.trim(), password);
      afterSignIn();
    } catch (caught) {
      setError(caught);
      setBusy(false);
    }
  };

  return (
    <Screen>
      <LanguageChoice />
      <View style={{ marginBottom: space.x4, gap: space.x1 }}>
        {strings.account.why.map((reason) => (
          <Txt key={reason}>{reason}</Txt>
        ))}
      </View>
      <Field
        label={strings.account.email}
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        textContentType="username"
        inputMode="email"
        autoCorrect={false}
      />
      <Field
        label={strings.account.password}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="current-password"
        textContentType="password"
        onSubmitEditing={() => void submit()}
      />
      {error ? <ErrorNotice error={error} /> : null}
      <LinkButton label={strings.mail.forgotten} onPress={() => router.push('/account/forgotten')} />
      <View style={{ gap: space.x2 }}>
        <Button label={strings.account.submitSignIn} kind="primary" busy={busy} disabled={!ready} onPress={() => void submit()} />
        <Button label={strings.account.skip} onPress={() => goBack('/')} />
      </View>
      <LinkButton label={strings.account.toRegister} onPress={() => router.replace('/account/register')} />
      {Platform.OS === 'web' ? (
        <Meta>
          {strings.account.webMemory}
        </Meta>
      ) : null}
    </Screen>
  );
}
