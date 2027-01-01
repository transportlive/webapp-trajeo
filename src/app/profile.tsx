import { router } from 'expo-router';
import { Linking, Platform, View } from 'react-native';
import { api } from '@/api';
import { session } from '@/api/session';
import { APP_VERSION } from '@/config';
import { ownsBoards, useKind } from '@/features/accounts/kind';
import { AdminEntry } from '@/features/admin/AdminEntry';
import { serverConfig } from '@/features/config';
import { ContributionsEntry } from '@/features/contributions/ContributionsEntry';
import { LanguageChoice } from '@/features/LanguageChoice';
import { preferences } from '@/features/preferences';
import { strings } from '@/i18n';
import { useStore } from '@/lib/store';
import { space } from '@/theme/tokens';
import { Button, ButtonRow, LinkButton } from '@/ui/Button';
import { Divider, ListRow, SectionTitle, SwitchRow } from '@/ui/Rows';
import { Screen } from '@/ui/Screen';
import { Meta, Txt } from '@/ui/Txt';

function setGamification(value: boolean, signedIn: boolean) {
  preferences.set({ gamification: value });
  // The server also stops counting. The local choice holds even if this fails.
  if (signedIn) api.updateMe({ gamification: value }).then((user) => session.set({ user }), () => {});
}

export default function ProfileScreen() {
  const { status, user } = useStore(session, (state) => state);
  const kind = useKind();
  const { zoomButtons, gamification } = useStore(preferences, (state) => state);
  const photosEnabled = useStore(serverConfig, (state) => state.config?.photosEnabled ?? false);
  const signedIn = status === 'signedIn';
  return (
    <Screen>
      <LanguageChoice />
      <SectionTitle>{strings.profile.account}</SectionTitle>
      {signedIn && user ? (
        <ListRow title={user.displayName} detail={`${user.email} · ${strings.profile.manage}`} onPress={() => router.push('/account')} />
      ) : (
        <>
          <Txt>{strings.profile.signedOut}</Txt>
          <View style={{ marginTop: space.x3 }}>
            <ButtonRow>
              <Button label={strings.profile.signIn} onPress={() => router.push('/account/sign-in')} />
              <Button label={strings.profile.register} onPress={() => router.push('/account/register')} />
            </ButtonRow>
          </View>
        </>
      )}
      <View style={{ marginTop: space.x4 }}>
        <Divider />
        <ListRow title={strings.board.open} detail={strings.board.openDetail} onPress={() => router.push('/board')} />
        <Divider />
        <ListRow title={strings.places.settings} onPress={() => router.push('/places')} />
        <Divider />
        {gamification ? (
          <>
            <ListRow title={strings.profile.contributions} onPress={() => router.push('/progress')} />
            <Divider />
          </>
        ) : null}
        <ListRow title={strings.profile.learn} onPress={() => router.push('/learn')} />
        <Divider />
        {photosEnabled && signedIn ? (
          <>
            <ListRow title={strings.profile.myPhotos} onPress={() => router.push('/photos/mine')} />
            <Divider />
          </>
        ) : null}
        {signedIn && ownsBoards(kind) ? (
          <>
            <ListRow title={strings.screens.entry} detail={strings.screens.entryDetail} onPress={() => router.push('/boards')} />
            <Divider />
          </>
        ) : null}
        {signedIn && kind === 'admin' ? (
          <>
            <AdminEntry />
            <Divider />
          </>
        ) : null}
        {signedIn && user?.role === 'moderator' ? (
          <>
            <ContributionsEntry />
            <Divider />
          </>
        ) : null}
        <ListRow title={strings.profile.data} onPress={() => router.push('/network')} />
        <Divider />
      </View>
      <SectionTitle>{strings.profile.settings}</SectionTitle>
      <SwitchRow label={strings.profile.zoomButtons} value={zoomButtons} onChange={(value) => preferences.set({ zoomButtons: value })} />
      <Divider />
      <SwitchRow label={strings.profile.gamification} value={gamification} onChange={(value) => setGamification(value, signedIn)} />
      <Divider />
      <Meta style={{ marginTop: space.x2 }}>
        {strings.profile.theme}
      </Meta>
      {Platform.OS === 'web' ? null : <LinkButton label={strings.location.openSettings} onPress={() => void Linking.openSettings()} />}
      <View style={{ marginTop: space.x4 }}>
        <Divider />
        <ListRow title={strings.profile.legal} onPress={() => router.push('/legal')} />
        <Divider />
      </View>
      <Meta style={{ marginTop: space.x4 }}>
        {`${strings.independence}\n${strings.profile.version(APP_VERSION)}`}
      </Meta>
    </Screen>
  );
}
