import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api } from '@/api';
import { ApiError } from '@/api/client';
import { session } from '@/api/session';
import { useMailSecret } from '@/features/accounts/useMailSecret';
import { strings } from '@/i18n';
import { useStore } from '@/lib/store';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { ErrorNotice, Notice } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

const texts = strings.mail;

/** Opened by the link of an e-mail. Needs the account: opening a link must not confirm the account of a stranger. */
export default function ConfirmScreen() {
  const secret = useMailSecret('confirm');
  const user = useStore(session, (state) => state.user);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const confirm = async () => {
    if (!secret) return;
    setBusy(true);
    setError(null);
    try {
      session.set({ user: await api.confirmAddress(secret) });
      setDone(true);
    } catch (caught) {
      setError(caught);
    }
    setBusy(false);
  };

  const toAccount = <Button label={texts.toAccount} onPress={() => router.replace('/account')} />;
  return (
    <Screen>
      <View style={{ gap: space.x3 }}>
        {done || user?.emailVerified ? (
          <>
            <Notice text={texts.confirmed} tone="ok" />
            {toAccount}
          </>
        ) : !secret ? (
          <>
            <Notice text={texts.incomplete} tone="danger" />
            {user ? toAccount : null}
          </>
        ) : !user ? (
          <>
            <Notice text={texts.confirmSignIn} />
            <Button label={strings.profile.signIn} kind="primary" onPress={() => router.push('/account/sign-in')} />
            <Meta>{texts.confirmNotMine}</Meta>
          </>
        ) : (
          <>
            <Txt>{texts.confirmFor(user.email)}</Txt>
            {error ? error instanceof ApiError && error.code === 'link_expired' ? <Notice text={texts.confirmExpired} tone="danger" /> : <ErrorNotice error={error} /> : null}
            <Button label={texts.confirm} kind="primary" busy={busy} onPress={() => void confirm()} />
            {error ? toAccount : null}
          </>
        )}
      </View>
    </Screen>
  );
}
