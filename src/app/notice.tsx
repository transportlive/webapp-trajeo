import { useState } from 'react';
import { View } from 'react-native';
import { api } from '@/api';
import { ApiError } from '@/api/client';
import type { Notice as NoticeStatus } from '@/models/photo';
import { strings } from '@/i18n';
import { formatDate } from '@/lib/time';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { Screen } from '@/ui/Screen';
import { ErrorNotice, Notice } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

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
      {error instanceof ApiError && error.status === 404 ? <Notice text={strings.flag.unknown} tone="danger" /> : error ? <ErrorNotice error={error} /> : null}
      {status ? (
        <View accessibilityLiveRegion="polite" style={{ gap: space.x2, marginTop: space.x4 }}>
          <Txt token="heading">{strings.flag.status[status.status]}</Txt>
          <Meta>
            {strings.flag.received(formatDate(status.receivedAt))}
          </Meta>
          {status.decision ? <Txt token="bodyStrong">{strings.flag.decisions[status.decision]}</Txt> : null}
          {status.reason ? <Txt>{status.reason}</Txt> : null}
          <Meta>
            {strings.flag.contact}
          </Meta>
        </View>
      ) : null}
    </Screen>
  );
}
