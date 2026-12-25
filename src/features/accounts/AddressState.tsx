import { useState } from 'react';
import { View } from 'react-native';
import { api } from '@/api';
import { useMailEnabled } from '@/features/config';
import { strings } from '@/i18n';
import type { User } from '@/models/user';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { ErrorNotice, Notice } from '@/ui/States';
import { Meta } from '@/ui/Txt';

const texts = strings.mail;

/** Is the address of the account confirmed? Says nothing when the service cannot write to it. */
export function AddressState({ user }: { user: User }) {
  const enabled = useMailEnabled();
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<unknown>(null);
  if (user.email === '') return <Notice text={texts.lost} tone="danger" />;
  if (!enabled || user.emailVerified === undefined) return null;
  if (user.emailVerified) return <Meta>{texts.confirmed}</Meta>;
  const send = async () => {
    setBusy(true);
    setSent(false);
    setError(null);
    try {
      await api.sendAddressLink();
      setSent(true);
    } catch (caught) {
      setError(caught);
    }
    setBusy(false);
  };
  return (
    <View style={{ gap: space.x2, marginVertical: space.x2 }}>
      <Notice text={sent ? texts.sentAgain : texts.unconfirmed} tone={sent ? 'ok' : undefined} />
      {error ? <ErrorNotice error={error} /> : null}
      <Button label={texts.sendAgain} busy={busy} onPress={() => void send()} />
    </View>
  );
}
