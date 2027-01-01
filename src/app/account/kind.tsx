import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api';
import { session } from '@/api/session';
import { AdministrationRequestPart } from '@/features/accounts/AdministrationForm';
import { ownsBoards, useKind } from '@/features/accounts/kind';
import { strings } from '@/i18n';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { ListRow, SectionTitle } from '@/ui/Rows';
import { Screen } from '@/ui/Screen';
import { ErrorNotice, Notice } from '@/ui/States';
import { Txt } from '@/ui/Txt';

const texts = strings.kinds;

export default function AccountKindScreen() {
  const kind = useKind();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [changed, setChanged] = useState(false);
  // An admin may have accepted the request since this session began.
  useEffect(() => {
    if (session.get().status !== 'signedIn') return;
    api.me().then((user) => session.set({ user }), () => {});
  }, []);
  if (!kind) {
    return (
      <Screen>
        <Notice text={texts.signedOut} />
        <Button label={strings.profile.signIn} kind="primary" onPress={() => router.replace('/account/sign-in')} />
      </Screen>
    );
  }
  const choose = async (wanted: 'user' | 'merchant') => {
    setBusy(true);
    setError(null);
    setChanged(false);
    try {
      session.set({ user: await api.chooseKind(wanted) });
      setChanged(true);
    } catch (caught) {
      setError(caught);
    }
    setBusy(false);
  };
  return (
    <Screen>
      <Txt token="title" heading>
        {texts.entry(texts.names[kind])}
      </Txt>
      <Txt style={styles.what}>{texts.what[kind]}</Txt>
      <View accessibilityLiveRegion="polite">{changed ? <Notice text={texts.changed} tone="ok" /> : null}</View>
      {error ? <ErrorNotice error={error} /> : null}
      {ownsBoards(kind) ? <ListRow title={strings.screens.entry} detail={strings.screens.entryDetail} onPress={() => router.push('/boards')} /> : null}
      {kind === 'user' ? (
        <>
          <SectionTitle>{texts.names.merchant}</SectionTitle>
          <Txt style={styles.what}>{texts.what.merchant}</Txt>
          <Button label={texts.toMerchant} kind="primary" busy={busy} onPress={() => void choose('merchant')} />
        </>
      ) : null}
      {kind === 'merchant' ? <Button label={texts.toUser} busy={busy} onPress={() => void choose('user')} /> : null}
      {kind === 'user' || kind === 'merchant' ? (
        <View style={styles.part}>
          <SectionTitle>{texts.administration}</SectionTitle>
          <Txt style={styles.what}>{texts.what.administration}</Txt>
          <AdministrationRequestPart />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({ what: { marginVertical: space.x2 }, part: { marginTop: space.x4 } });
