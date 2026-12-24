import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api';
import { ApiError } from '@/api/client';
import { strings } from '@/i18n';
import type { CreatedToken } from '@/models/apiToken';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { Segmented } from '@/ui/Segmented';
import { ErrorNotice, Notice } from '@/ui/States';
import { Txt } from '@/ui/Txt';

const texts = strings.developers.tokens;
const wrongPassword = (error: unknown) => error instanceof ApiError && error.status === 403 && error.code === 'invalid_credentials';

export function NewTokenForm({ days, most, onCreated }: { days: number[]; most: number; onCreated: (token: CreatedToken) => void }) {
  const [name, setName] = useState('');
  const [life, setLife] = useState(days[0]);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const created = await api.createApiToken({ name: name.trim(), days: life, currentPassword: password });
      setName('');
      onCreated(created);
    } catch (reason) {
      setError(reason);
    }
    setPassword('');
    setBusy(false);
  };

  return (
    <View>
      <Field label={texts.name} hint={texts.nameHint} value={name} onChangeText={setName} maxLength={60} />
      <View style={styles.life}>
        <Txt token="label">{texts.life}</Txt>
        <Segmented label={texts.life} value={life} onChange={setLife} options={days.map((value) => ({ value, label: texts.days(value) }))} />
      </View>
      <Field label={strings.account.currentPassword} hint={texts.passwordHint} value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" />
      {error ? wrongPassword(error) ? <Notice text={strings.account.wrongPassword} tone="danger" /> : <ErrorNotice error={error} full={texts.full(most)} /> : null}
      <Button label={texts.create} kind="primary" busy={busy} disabled={!name.trim() || !password} onPress={() => void create()} />
    </View>
  );
}

const styles = StyleSheet.create({ life: { gap: space.x1, marginBottom: space.x4 } });
