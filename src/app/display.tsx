import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useBoardLanguage } from '@/features/displays/useBoardLanguage';
import { DisplayBoard } from '@/features/displays/DisplayBoard';
import { useDisplay } from '@/features/displays/useDisplay';
import { strings } from '@/i18n';
import { useServiceNow } from '@/lib/clock';
import { isReloadTime, readSecret } from '@/lib/display';
import { keepAwake } from '@/lib/keepAwake';
import { space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { Txt } from '@/ui/Txt';

const texts = strings.display;
const onWeb = Platform.OS === 'web';

/** The part after "#" of the address, which no server receives. */
function useSecret(): string | null {
  const params = useLocalSearchParams<{ '#'?: string }>();
  const [hash, setHash] = useState(() => (onWeb ? window.location.hash : undefined));
  useEffect(() => {
    if (!onWeb) return;
    const read = () => setHash(window.location.hash);
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);
  return readSecret(onWeb ? hash : params['#']);
}

/** Loads the page again in the night, only when the site answers: a television must not end on an error page. */
function useNightlyReload(ready: boolean) {
  const [openedAt] = useState(() => Date.now() / 1000);
  useEffect(() => {
    if (!onWeb || !ready) return;
    const timer = setInterval(() => {
      if (!isReloadTime(openedAt, Date.now() / 1000, new Date().getHours())) return;
      fetch(window.location.pathname, { cache: 'no-store' }).then(
        (answer) => {
          if (answer.ok) window.location.reload();
        },
        () => {},
      );
      // Not all the screens at the same minute.
    }, (20 + Math.random() * 20) * 60_000);
    return () => clearInterval(timer);
  }, [openedAt, ready]);
}

/** A browser only fills the screen when it is touched. */
function fillScreen() {
  if (onWeb && !document.fullscreenElement) void document.documentElement.requestFullscreen?.().catch(() => {});
}

/** For a television: no menu, nothing to touch, no account. */
export default function DisplayScreen() {
  const palette = usePalette();
  const { width, height } = useWindowDimensions();
  const secret = useSecret();
  const { board, ended, failed } = useDisplay(secret);
  const spoken = useBoardLanguage(board);
  const now = useServiceNow(5_000);
  useEffect(keepAwake, []);
  useNightlyReload(board !== null);
  const [title, detail] = !secret ? [texts.noSecret] : ended ? [texts.ended, texts.endedDetail] : failed ? [texts.noNetwork] : [texts.starting];
  return (
    <View style={[styles.fill, { backgroundColor: palette.base }]} {...(onWeb ? ({ onClick: fillScreen } as object) : null)}>
      <Stack.Screen options={{ headerShown: false, title: board?.name ?? strings.screens.editTitle }} />
      {board ? (
        <DisplayBoard key={spoken} board={board} width={width} height={height} now={now} />
      ) : (
        <View style={styles.message} accessibilityLiveRegion="polite">
          <Txt token="title" style={styles.center}>
            {title}
          </Txt>
          {detail ? <Txt style={styles.center}>{detail}</Txt> : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, overflow: 'hidden' },
  message: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.x6, gap: space.x3 },
  center: { textAlign: 'center' },
});
