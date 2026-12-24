import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api';
import { strings } from '@/i18n';
import { formatDate, formatIsoDay } from '@/lib/time';
import type { ApiToken } from '@/models/apiToken';
import { space } from '@/theme/tokens';
import { Button, ButtonRow, LinkButton } from '@/ui/Button';
import { ErrorNotice } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

const texts = strings.developers.tokens;

export function TokenRow({ token, onRevoked }: { token: ApiToken; onRevoked: () => void }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const revoke = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.revokeApiToken(token.id);
      onRevoked();
    } catch (reason) {
      setError(reason);
    }
    setBusy(false);
  };
  return (
    <View style={styles.token}>
      <Txt token="bodyStrong">{token.name}</Txt>
      <Meta>{texts.starts(token.prefix)}</Meta>
      <Meta>{texts.created(formatDate(token.createdAt))}</Meta>
      <Meta color={token.expired ? 'danger' : 'inkSecondary'}>{(token.expired ? texts.expired : texts.expires)(formatDate(token.expiresAt))}</Meta>
      <Meta>{token.lastUsedDate ? texts.used(formatIsoDay(token.lastUsedDate)) : texts.neverUsed}</Meta>
      {error ? <ErrorNotice error={error} /> : null}
      {asking ? (
        <View style={styles.ask}>
          <Txt>{texts.revokeNote}</Txt>
          <ButtonRow>
            <Button label={texts.revokeConfirm} kind="danger" busy={busy} onPress={() => void revoke()} />
            <Button label={strings.common.cancel} onPress={() => setAsking(false)} />
          </ButtonRow>
        </View>
      ) : (
        <LinkButton label={texts.revoke(token.name)} color="danger" onPress={() => setAsking(true)} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  token: { paddingVertical: space.x3 },
  ask: { gap: space.x2, marginTop: space.x2 },
});
