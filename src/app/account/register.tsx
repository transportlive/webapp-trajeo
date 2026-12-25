import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, View } from 'react-native';
import { ApiError } from '@/api/client';
import { register } from '@/api/session';
import { TERMS_VERSION } from '@/config';
import { afterSignIn, parseBirthDate } from '@/features/account';
import { serverConfig } from '@/features/config';
import { LanguageChoice } from '@/features/LanguageChoice';
import { goBack } from '@/features/navigation';
import { strings } from '@/i18n';
import { useDraft } from '@/lib/draft';
import { useStore } from '@/lib/store';
import { space } from '@/theme/tokens';
import { Button, LinkButton } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { CheckRow } from '@/ui/Rows';
import { Screen } from '@/ui/Screen';
import { Segmented } from '@/ui/Segmented';
import { ErrorNotice } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

const MIN_PASSWORD = 10;

export default function RegisterScreen() {
  const [email, setEmail] = useDraft('account/email');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useDraft('account/name');
  const [birthDate, setBirthDate] = useState('');
  const [kind, setKind] = useState<'user' | 'merchant'>('user');
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const minimumAge = useStore(serverConfig, (state) => state.config?.minimumAge ?? 13);

  const parsed = parseBirthDate(birthDate);
  const dateError = birthDate.trim().length >= 10 && !parsed ? strings.account.invalidDate : null;
  const ready = email.includes('@') && password.length >= MIN_PASSWORD && displayName.trim().length >= 2 && parsed !== null && accepted;

  const submit = async () => {
    if (!ready || busy || !parsed) return;
    setBusy(true);
    setError(null);
    try {
      // The version sent is the one this app shows, never one it has not displayed.
      await register({ email: email.trim(), password, displayName: displayName.trim(), birthDate: parsed, termsVersion: TERMS_VERSION, ...(kind === 'merchant' ? { kind } : null) });
      afterSignIn();
    } catch (caught) {
      setError(caught);
      setBusy(false);
      // Not kept on screen: trying other dates is not the point.
      if (caught instanceof ApiError && caught.code === 'underage') setBirthDate('');
    }
  };

  return (
    <Screen>
      <LanguageChoice />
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
        hint={strings.account.passwordHint}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
      />
      <Field label={strings.account.displayName} hint={strings.account.displayNameHint} value={displayName} onChangeText={setDisplayName} maxLength={30} />
      <Field
        label={strings.account.birthDate}
        hint={strings.account.birthHint(minimumAge)}
        error={dateError}
        value={birthDate}
        onChangeText={setBirthDate}
        keyboardType="numbers-and-punctuation"
        autoComplete="off"
        maxLength={10}
      />
      <View style={{ gap: space.x1, marginBottom: space.x4 }}>
        <Txt token="label">{strings.kinds.question}</Txt>
        <Segmented
          label={strings.kinds.question}
          value={kind}
          options={[{ value: 'user', label: strings.kinds.choices.user }, { value: 'merchant', label: strings.kinds.choices.merchant }]}
          onChange={setKind}
        />
        <Meta>{kind === 'merchant' ? strings.kinds.merchantHint : strings.kinds.administrationHint}</Meta>
      </View>
      <CheckRow label={strings.account.acceptTerms} checked={accepted} onChange={setAccepted} />
      <LinkButton label={strings.account.readTerms} onPress={() => router.push({ pathname: '/legal/[page]', params: { page: 'terms' } })} />
      <Meta>
        {strings.account.privacyShort}
      </Meta>
      <LinkButton label={strings.account.readPrivacy} onPress={() => router.push({ pathname: '/legal/[page]', params: { page: 'privacy' } })} />
      {error ? <ErrorNotice error={error} /> : null}
      <View style={{ gap: space.x2 }}>
        <Button label={strings.account.submitRegister} kind="primary" busy={busy} disabled={!ready} onPress={() => void submit()} />
        <Button label={strings.account.skip} onPress={() => goBack('/')} />
      </View>
      <LinkButton label={strings.account.toSignIn} onPress={() => router.replace('/account/sign-in')} />
      {Platform.OS === 'web' ? (
        <Meta>
          {strings.account.webMemory}
        </Meta>
      ) : null}
    </Screen>
  );
}
