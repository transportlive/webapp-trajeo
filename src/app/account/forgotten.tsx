import { useState } from 'react';
import { View } from 'react-native';
import { api } from '@/api';
import { useMailEnabled } from '@/features/config';
import { goBack } from '@/features/navigation';
import { strings } from '@/i18n';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { Screen } from '@/ui/Screen';
import { ErrorNotice, Notice } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

const texts = strings.mail;

export default function ForgottenScreen() {
  const enabled = useMailEnabled();
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const ready = email.includes('@');

  const send = async () => {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.forgotPassword(email.trim());
      setSentTo(email.trim());
    } catch (caught) {
      setError(caught);
    }
    setBusy(false);
  };

  if (enabled === false) {
    return (
      <Screen>
        <Notice text={texts.off} />
        <Button label={strings.common.back} onPress={() => goBack('/account/sign-in')} />
      </Screen>
    );
  }
  if (sentTo) {
    return (
      <Screen>
        <View style={{ gap: space.x4 }}>
          <Notice text={texts.sent(sentTo)} tone="ok" />
          <Meta>{texts.notReceived}</Meta>
          <Button label={texts.otherAddress} onPress={() => setSentTo(null)} />
        </View>
      </Screen>
    );
  }
  return (
    <Screen>
      <Txt style={{ marginBottom: space.x4 }}>{texts.forgottenIntro}</Txt>
      <Field
        label={strings.account.email}
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        textContentType="username"
        inputMode="email"
        autoCorrect={false}
        onSubmitEditing={() => void send()}
      />
      {error ? <ErrorNotice error={error} /> : null}
      <Button label={texts.send} kind="primary" busy={busy} disabled={!ready} onPress={() => void send()} />
    </Screen>
  );
}
