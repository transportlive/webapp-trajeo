import { useState } from 'react';
import { View } from 'react-native';
import { api } from '@/api/endpoints';
import type { Notice as NoticeStatus } from '@/api/types';
import { strings } from '@/i18n';
import { formatDate } from '@/lib/time';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { Screen } from '@/ui/Screen';
import { ErrorNotice } from '@/ui/States';
import { Txt } from '@/ui/Txt';

export default function NoticeScreen() {
  const [id, setId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [status, setStatus] = useState<NoticeStatus | null>(null);
  const check = async () => {
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      setStatus(await api.notice(id.trim()));
    } catch (caught) {
      setError(caught);
    }
    setBusy(false);
  };
  return (
    <Screen>
      <Field label={strings.flag.noticeId} value={id} onChangeText={setId} autoCapitalize="none" autoCorrect={false} />
      <Button label={strings.flag.check} kind="primary" busy={busy} disabled={!id.trim()} onPress={() => void check()} />
      {error ? <ErrorNotice error={error} /> : null}
      {status ? (
        <View accessibilityLiveRegion="polite" style={{ gap: space.x2, marginTop: space.x4 }}>
          <Txt token="heading">{strings.flag.status[status.status]}</Txt>
          <Txt token="meta" color="inkSecondary">
            {strings.flag.received(formatDate(status.receivedAt))}
          </Txt>
          {status.decision ? <Txt token="bodyStrong">{strings.flag.decisions[status.decision]}</Txt> : null}
          {status.reason ? <Txt>{status.reason}</Txt> : null}
          <Txt token="meta" color="inkSecondary">
            {strings.flag.contact}
          </Txt>
        </View>
      ) : null}
    </Screen>
  );
}
