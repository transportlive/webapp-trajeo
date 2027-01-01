import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { api } from '@/api';
import { ApiError } from '@/api/client';
import { resetPassword } from '@/api/session';
import { afterReset } from '@/features/account';
import { useMailSecret } from '@/features/accounts/useMailSecret';
import { strings } from '@/i18n';
import { keyFor } from '@/lib/mailLink';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { Screen } from '@/ui/Screen';
import { ErrorNotice, Notice, Skeleton } from '@/ui/States';
import { Txt } from '@/ui/Txt';

const texts = strings.mail;
const MIN_PASSWORD = 10;
const hasCode = (error: unknown, code: string) => error instanceof ApiError && error.code === code;
const isOver = (error: unknown) => hasCode(error, 'link_expired');

function NoLink({ text }: { text: string }) {
  return (
    <View style={{ gap: space.x3 }}>
      <Notice text={text} tone="danger" />
      <Button label={texts.askAgain} kind="primary" onPress={() => router.replace('/account/forgotten')} />
    </View>
  );
}

function NewPassword({ linkKey, onOver }: { linkKey: string; onOver: () => void }) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const ready = password.length >= MIN_PASSWORD;
  const save = async () => {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      await resetPassword(linkKey, password);
      afterReset();
    } catch (caught) {
      if (isOver(caught)) return onOver();
      setError(caught);
      setBusy(false);
    }
  };
  return (
    <View>
      <Txt style={{ marginBottom: space.x4 }}>{texts.resetIntro}</Txt>
      <Field
        label={strings.account.newPassword}
        hint={strings.account.passwordHint}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
        onSubmitEditing={() => void save()}
      />
      {error ? <ErrorNotice error={error} /> : null}
      <Button label={texts.save} kind="primary" busy={busy} disabled={!ready} onPress={() => void save()} />
    </View>
  );
}

/** Somebody may have signed up with the address of another person: their account is never opened. */
function Unproven({ linkKey, onOver }: { linkKey: string; onOver: () => void }) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const takeBack = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.takeAddressBack(linkKey);
      setDone(true);
    } catch (caught) {
      if (isOver(caught)) return onOver();
      setError(caught);
    }
    setBusy(false);
  };
  if (done) {
    return (
      <View style={{ gap: space.x3 }}>
        <Notice text={texts.takenBack} tone="ok" />
        <Button label={strings.profile.register} kind="primary" onPress={() => router.replace('/account/register')} />
      </View>
    );
  }
  return (
    <View style={{ gap: space.x3 }}>
      <Txt token="title" heading>
        {texts.unprovenTitle}
      </Txt>
      <Txt>{texts.unproven}</Txt>
      <Txt>{texts.unprovenOwn}</Txt>
      <Txt>{texts.unprovenOther}</Txt>
      {error ? <ErrorNotice error={error} /> : null}
      <Button label={texts.takeBack} busy={busy} onPress={() => void takeBack()} />
    </View>
  );
}

/**
 * Opened by the link of an e-mail, which then works for this page only. Programs that check e-mails follow
 * links too, but do not run the page: they open nothing.
 */
export default function ResetScreen() {
  const secret = useMailSecret('reset');
  const [round, setRound] = useState(0);
  const [found, setFound] = useState<{ secret: string; gives?: 'password' | 'address'; error?: unknown; over?: string } | null>(null);
  useEffect(() => {
    if (!secret) return;
    const controller = new AbortController();
    api.openPasswordLink(secret, keyFor(secret), controller.signal).then(
      ({ gives }) => setFound({ secret, gives }),
      (error: unknown) => {
        if (!controller.signal.aborted) setFound({ secret, error, over: isOver(error) ? texts.expired : hasCode(error, 'link_opened') ? texts.opened : undefined });
      },
    );
    return () => controller.abort();
  }, [secret, round]);
  // The answer about an earlier link says nothing of this one.
  const state = found?.secret === secret ? found : null;
  const onOver = () => secret && setFound({ secret, over: texts.expired });
  return (
    <Screen>
      {!secret ? (
        <NoLink text={texts.incomplete} />
      ) : !state ? (
        <View accessibilityLabel={texts.checking}>
          <Skeleton lines={3} />
        </View>
      ) : state.over ? (
        <NoLink text={state.over} />
      ) : state.error ? (
        <ErrorNotice
          error={state.error}
          onRetry={() => {
            setFound(null);
            setRound(round + 1);
          }}
        />
      ) : state.gives === 'address' ? (
        <Unproven linkKey={keyFor(secret)} onOver={onOver} />
      ) : (
        <NewPassword linkKey={keyFor(secret)} onOver={onOver} />
      )}
    </Screen>
  );
}
