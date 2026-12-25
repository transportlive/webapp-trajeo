import { Stack, router } from 'expo-router';
import { useEffect } from 'react';
import { Platform, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { DisplayBoard } from '@/features/displays/DisplayBoard';
import { TelevisionBar } from '@/features/displays/TelevisionBar';
import { CONNECT_PATH, WaitingTelevision } from '@/features/displays/WaitingTelevision';
import { useBoardLanguage } from '@/features/displays/useBoardLanguage';
import { fillScreen, useNightlyReload } from '@/features/displays/page';
import { useTelevision } from '@/features/displays/useTelevision';
import type { TelevisionState } from '@/features/displays/useTelevision';
import { strings } from '@/i18n';
import { useServiceNow } from '@/lib/clock';
import { keepAwake } from '@/lib/keepAwake';
import { space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { LinkButton } from '@/ui/Button';
import { Txt } from '@/ui/Txt';

const texts = strings.television;
const onWeb = Platform.OS === 'web';
/** Narrower than any television: somebody opened this page on a phone. */
const PHONE = 600;

/** The short address for a television: a code first, then the board of the person who typed it. No account here. */
export default function TelevisionScreen() {
  const palette = usePalette();
  const { width, height } = useWindowDimensions();
  const television = useTelevision();
  const { board } = television;
  const spoken = useBoardLanguage(board);
  useEffect(keepAwake, []);
  useNightlyReload(true);
  const shows = board !== null;
  // OK on the remote control fills the screen; with a board, the bar has a button for that.
  useEffect(() => {
    if (!onWeb || shows) return;
    const onKey = ({ key }: KeyboardEvent) => {
      if (key === 'Enter') fillScreen();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shows]);
  const isPhone = Math.min(width, height) < PHONE;
  return (
    <View style={[styles.fill, { backgroundColor: palette.base }]} {...(onWeb && !isPhone ? ({ onClick: fillScreen } as object) : null)}>
      <Content key={spoken} television={television} isPhone={isPhone} width={width} height={height} />
    </View>
  );
}

/** Everything with a text: drawn anew when the language changes. */
function Content({ television, isPhone, width, height }: { television: TelevisionState; isPhone: boolean; width: number; height: number }) {
  const { board, code, known, failed, starting } = television;
  const now = useServiceNow(5_000);
  return (
    <>
      <Stack.Screen options={{ headerShown: false, title: board?.name ?? texts.title }} />
      {board ? (
        <>
          <DisplayBoard board={board} width={width} height={height} now={now} />
          <TelevisionBar />
        </>
      ) : starting ? (
        <View style={styles.message} accessibilityLiveRegion="polite">
          <Txt token="title" style={styles.center}>
            {failed ? texts.noNetwork : texts.starting}
          </Txt>
        </View>
      ) : isPhone ? (
        <ScrollView>
          <View style={styles.phone}>
            <LinkButton label={texts.onPhone} onPress={() => router.replace(CONNECT_PATH)} />
          </View>
          <WaitingTelevision code={code} known={known} failed={failed} width={width} height={Math.max(height, width * 1.7)} />
        </ScrollView>
      ) : (
        <WaitingTelevision code={code} known={known} failed={failed} width={width} height={height} />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, overflow: 'hidden' },
  message: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.x6 },
  center: { textAlign: 'center' },
  phone: { padding: space.x4 },
});
