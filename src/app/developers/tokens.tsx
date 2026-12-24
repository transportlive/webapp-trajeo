import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api';
import { ApiError } from '@/api/client';
import { useResource } from '@/api/resource';
import { session } from '@/api/session';
import { CodeBlock } from '@/features/developers/CodeBlock';
import { NewTokenForm } from '@/features/developers/NewTokenForm';
import { TokenRow } from '@/features/developers/TokenRow';
import { strings } from '@/i18n';
import { useStore } from '@/lib/store';
import { formatClock } from '@/lib/time';
import type { CreatedToken } from '@/models/apiToken';
import { space } from '@/theme/tokens';
import { Button, ButtonRow } from '@/ui/Button';
import { Divided, SectionTitle } from '@/ui/Rows';
import { Screen } from '@/ui/Screen';
import { Notice, Pending } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

const texts = strings.developers.tokens;

function Tokens() {
  const offer = useResource('developers', api.developerOffer, { staleMs: 300_000 });
  const list = useResource('me/api-tokens', api.apiTokens, { staleMs: 0 });
  // Only here: it is gone with the screen.
  const [created, setCreated] = useState<CreatedToken | null>(null);
  if (offer.data?.enabled === false || (offer.error instanceof ApiError && offer.error.status === 404)) return <Notice text={strings.developers.closed} />;
  const { items, usage } = list.data ?? {};
  const active = items?.filter((token) => !token.expired).length ?? 0;
  const most = offer.data?.tokensPerAccount ?? 0;
  return (
    <>
      {created ? (
        <View style={styles.section}>
          <SectionTitle>{texts.ready(created.name)}</SectionTitle>
          <Txt>{texts.once}</Txt>
          <CodeBlock text={created.token} copyLabel={texts.copy} />
          <Button label={texts.done} onPress={() => setCreated(null)} />
        </View>
      ) : null}
      <SectionTitle>{texts.today}</SectionTitle>
      {usage ? (
        <>
          <Txt token="bodyStrong">{texts.usage(usage.today, usage.perDay)}</Txt>
          <Meta>{texts.reset(formatClock(usage.resetsAt), usage.perMinute)}</Meta>
        </>
      ) : null}
      <SectionTitle>{texts.list}</SectionTitle>
      <Pending resource={list} lines={2} />
      {items?.length === 0 ? <Txt color="inkSecondary">{texts.none}</Txt> : null}
      {items?.map((token) => (
        <Divided key={token.id}>
          <TokenRow
            token={token}
            onRevoked={() => {
              if (created?.id === token.id) setCreated(null);
              list.refresh();
            }}
          />
        </Divided>
      ))}
      <SectionTitle>{texts.new}</SectionTitle>
      <Pending resource={offer} lines={2} />
      {offer.data && active >= most ? <Notice text={texts.full(most)} /> : null}
      {offer.data && active < most ? (
        <NewTokenForm
          days={offer.data.tokenDays}
          most={most}
          onCreated={(token) => {
            setCreated(token);
            list.refresh();
          }}
        />
      ) : null}
    </>
  );
}

export default function ApiTokensScreen() {
  const signedIn = useStore(session, (state) => state.user !== null);
  return (
    <Screen>
      <Txt>{texts.intro}</Txt>
      {signedIn ? (
        <Tokens />
      ) : (
        <View style={styles.section}>
          <Notice text={texts.signedOut} />
          <ButtonRow>
            <Button label={strings.profile.signIn} kind="primary" onPress={() => router.push('/account/sign-in')} />
            <Button label={strings.profile.register} onPress={() => router.push('/account/register')} />
          </ButtonRow>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ section: { gap: space.x2 } });
