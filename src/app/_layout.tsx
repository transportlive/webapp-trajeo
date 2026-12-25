import { SofiaSans_400Regular } from '@expo-google-fonts/sofia-sans/400Regular';
import { SofiaSans_600SemiBold } from '@expo-google-fonts/sofia-sans/600SemiBold';
import { SofiaSans_700Bold } from '@expo-google-fonts/sofia-sans/700Bold';
import { SofiaSansExtraCondensed_700Bold } from '@expo-google-fonts/sofia-sans-extra-condensed/700Bold';
import { SofiaSansExtraCondensed_800ExtraBold } from '@expo-google-fonts/sofia-sans-extra-condensed/800ExtraBold';
import { loadAsync } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import type { ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useMemo } from 'react';
import { Platform, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { sendEndedSessions } from '@/api/endedSessions';
import { keepTrying } from '@/api/keepTrying';
import { restoreSession, session } from '@/api/session';
import { APP_NAME } from '@/config';
import { loadCarriers } from '@/features/carriers';
import { loadConfig } from '@/features/config';
import { syncFollows } from '@/features/follows';
import { appLanguage, startLanguage, tellAccount } from '@/features/language';
import { goBack } from '@/features/navigation';
import { PageTitle } from '@/lib/pageTitle';
import { WantedPage } from '@/features/WantedPage';
import { loadRoutes } from '@/features/network';
import { loadPlaceNames } from '@/features/placeNames';
import { finishLeaving, keepPushToken, listenToNotifications } from '@/features/push';
import { strings } from '@/i18n';
import { keepInsideApp } from '@/lib/browserHistory';
import { keepSecretsOut, takeMailSecret } from '@/lib/mailLink';
import { useStore } from '@/lib/store';
import { mapCode } from '@/map/library';
import { fonts, palettes, size } from '@/theme/tokens';
import { useScheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { Pressy } from '@/ui/Pressy';
import { ChevronLeft } from '@/ui/icons';
import { Screen } from '@/ui/Screen';
import { Notice } from '@/ui/States';

keepInsideApp();
if (Platform.OS === 'web' && typeof window !== 'undefined') keepSecretsOut();
takeMailSecret();
startLanguage();

const FONTS = {
  SofiaSans_400Regular,
  SofiaSans_600SemiBold,
  SofiaSans_700Bold,
  SofiaSansExtraCondensed_700Bold,
  SofiaSansExtraCondensed_800ExtraBold,
};
const FONT_PATIENCE_MS = 4_000;

/** A television shows one board for weeks: the map, the account and the list of lines stay out of its page. */
const ON_DISPLAY = Platform.OS === 'web' && typeof window !== 'undefined' && /^\/(display|tv)\/?$/.test(window.location.pathname);

/** The page that waits under the first one, for the way back. */
export const unstable_settings = ON_DISPLAY ? {} : { initialRouteName: '(tabs)' };

async function restoreAccount() {
  // The user may have signed in by hand between two tries.
  if (session.get().status === 'signedIn') return;
  if (!(await restoreSession())) throw new Error('session not restored yet');
}

/** The web header has a small button named in English. Phones keep the system one. */
function WebBackButton() {
  const palette = palettes[useScheme()];
  return (
    <Pressy accessibilityRole="button" accessibilityLabel={strings.common.back} onPress={() => goBack('/')} style={styles.back}>
      <ChevronLeft size={24} color={palette.ink} />
    </Pressy>
  );
}

export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  return (
    <Screen topInset>
      <Notice text={strings.errors.crashed} tone="danger" />
      <Button label={strings.common.retry} onPress={() => void retry()} />
    </Screen>
  );
}

export default function RootLayout() {
  const scheme = useScheme();
  const palette = palettes[scheme];
  // Not awaited: system fonts are used until these are ready. On a slow network they leave the way to the map.
  useEffect(() => {
    const patience = new Promise((resolve) => setTimeout(resolve, FONT_PATIENCE_MS));
    void Promise.race([mapCode, patience])
      .then(() => loadAsync(FONTS))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const tasks = ON_DISPLAY ? [loadConfig, loadCarriers, loadPlaceNames] : [loadConfig, loadCarriers, loadRoutes, loadPlaceNames, restoreAccount, sendEndedSessions, finishLeaving];
    const stops = [...tasks.map(keepTrying), listenToNotifications()];
    return () => stops.forEach((stop) => stop());
  }, []);

  const signedIn = useStore(session, (state) => state.status === 'signedIn');
  useEffect(() => {
    if (!signedIn) return;
    void syncFollows();
    void tellAccount().catch(() => {});
    return keepPushToken();
  }, [signedIn]);

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(palette.base);
  }, [palette]);

  const { language, ready } = useStore(appLanguage, (state) => state);
  return ready ? <Pages key={language} /> : null;
}

/**
 * Everything with a text. A change of language draws it anew: the pages keep their place, which the container
 * around them holds, and what runs behind them in `RootLayout` never stops.
 */
function Pages() {
  const scheme = useScheme();
  const palette = palettes[scheme];
  const navigationTheme = useMemo(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: palette.accent,
        background: palette.base,
        card: palette.raised,
        text: palette.ink,
        border: palette.lineSubtle,
      },
    };
  }, [scheme, palette]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={navigationTheme}>
        <StatusBar style="auto" />
        <Stack
          screenOptions={{
            headerTitleStyle: { fontFamily: fonts.bold, fontSize: 19 },
            headerBackButtonDisplayMode: 'minimal',
            headerShadowVisible: false,
            headerStyle: { backgroundColor: palette.base },
            title: APP_NAME,
            ...(Platform.OS === 'web' ? { headerLeft: () => <WebBackButton /> } : null),
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false, title: APP_NAME }} />
          <Stack.Screen name="search" options={{ title: strings.search.title }} />
          <Stack.Screen name="list" options={{ title: strings.list.title }} />
          <Stack.Screen name="alerts/index" options={{ title: strings.alerts.title }} />
          <Stack.Screen name="alerts/[id]" options={{ title: strings.alerts.title }} />
          <Stack.Screen name="detours" options={{ title: strings.detour.listTitle }} />
          <Stack.Screen name="follow/[kind]/[id]" options={{ title: strings.rule.title }} />
          <Stack.Screen name="network/index" options={{ title: strings.network.title }} />
          <Stack.Screen name="network/data" options={{ title: strings.data.title }} />
          <Stack.Screen name="developers/index" options={{ title: strings.developers.title }} />
          <Stack.Screen name="developers/tokens" options={{ title: strings.developers.tokens.title }} />
          <Stack.Screen name="network/statistics/index" options={{ title: strings.statistics.title }} />
          <Stack.Screen name="network/statistics/[routeId]" options={{ title: strings.statistics.lineTitle }} />
          <Stack.Screen name="learn/index" options={{ title: strings.learn.title }} />
          <Stack.Screen name="learn/[slug]" options={{ title: strings.learn.title }} />
          <Stack.Screen name="learn/line/[routeId]" options={{ title: strings.line.learnCard }} />
          <Stack.Screen name="tickets" options={{ title: strings.ticket.title }} />
          <Stack.Screen name="profile" options={{ title: strings.profile.title }} />
          <Stack.Screen name="progress" options={{ title: strings.progress.title }} />
          <Stack.Screen name="account/sign-in" options={{ title: strings.account.signInTitle }} />
          <Stack.Screen name="account/register" options={{ title: strings.account.registerTitle }} />
          <Stack.Screen name="account/forgotten" options={{ title: strings.mail.forgottenTitle }} />
          <Stack.Screen name="account/reset" options={{ title: strings.mail.resetTitle }} />
          <Stack.Screen name="account/confirm" options={{ title: strings.mail.confirmTitle }} />
          <Stack.Screen name="account/index" options={{ title: strings.account.manageTitle }} />
          <Stack.Screen name="account/kind" options={{ title: strings.kinds.title }} />
          <Stack.Screen name="boards/index" options={{ title: strings.screens.entry }} />
          <Stack.Screen name="boards/[id]" options={{ title: strings.screens.editTitle }} />
          <Stack.Screen name="boards/connect" options={{ title: strings.televisions.connect }} />
          <Stack.Screen name="tv" options={{ headerShown: false, title: strings.television.title }} />
          <Stack.Screen name="display" options={{ headerShown: false, title: APP_NAME }} />
          <Stack.Screen name="places" options={{ title: strings.places.settings }} />
          <Stack.Screen name="board/index" options={{ title: strings.board.title }} />
          <Stack.Screen name="board/add" options={{ title: strings.board.addTitle }} />
          <Stack.Screen name="board/places" options={{ title: strings.board.places }} />
          <Stack.Screen name="board/commute/[id]" options={{ title: strings.commute.editTitle }} />
          <Stack.Screen name="board/alerts/index" options={{ title: strings.commuteAlert.title }} />
          <Stack.Screen name="board/alerts/[id]" options={{ title: strings.commuteAlert.title }} />
          <Stack.Screen name="photos/[routeId]" options={{ title: strings.photos.title }} />
          <Stack.Screen name="photos/new" options={{ title: strings.photoNew.title }} />
          <Stack.Screen name="photos/mine" options={{ title: strings.photos.mine }} />
          <Stack.Screen name="photos/flag/[id]" options={{ title: strings.flag.title }} />
          <Stack.Screen name="notice" options={{ title: strings.flag.follow }} />
          <Stack.Screen name="legal/index" options={{ title: strings.legal.title }} />
          <Stack.Screen name="legal/[page]" options={{ title: strings.legal.title }} />
        </Stack>
        <WantedPage />
        <PageTitle />
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  back: { width: size.touch, height: size.touch, alignItems: 'center', justifyContent: 'center' },
});
