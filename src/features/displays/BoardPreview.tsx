import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api';
import { useResourceFor } from '@/api/resource';
import { strings } from '@/i18n';
import { useServiceNow } from '@/lib/clock';
import type { BoardContent } from '@/models/board';
import { radius, space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { SectionTitle } from '@/ui/Rows';
import { ErrorNotice, Skeleton } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';
import { DisplayBoard } from './DisplayBoard';

const texts = strings.screens;
const TYPING_MS = 600;
/** Drawn at the size of a small screen, then shrunk: a phone shows the same proportions as the television. */
const DRAWN = { width: 1280, height: 720 };

/** The same drawing as on the screen, in small, with the data of now. */
export function BoardPreview({ name, content }: { name: string; content: BoardContent | null }) {
  const palette = usePalette();
  const [width, setWidth] = useState(0);
  const key = content ? JSON.stringify({ ...content, theme: 'auto' }) : null;
  // A choice is often followed by another one.
  const [asked, setAsked] = useState(key);
  useEffect(() => {
    const timer = setTimeout(() => setAsked(key), TYPING_MS);
    return () => clearTimeout(timer);
  }, [key]);
  const now = useServiceNow(10_000);
  const preview = useResourceFor(asked, (text) => `me/board-preview/${text}`, (text, signal) => api.previewBoard(JSON.parse(text) as BoardContent, signal), { staleMs: 15_000, pollMs: 30_000 });
  const data = preview.data?.data;
  return (
    <View>
      <SectionTitle>{texts.preview}</SectionTitle>
      <Meta>{texts.previewHint}</Meta>
      <View onLayout={({ nativeEvent }) => setWidth(Math.floor(nativeEvent.layout.width) - 2)} style={[styles.frame, { borderColor: palette.lineControl }]}>
        {!content ? (
          <Txt color="inkSecondary" style={styles.empty}>
            {texts.previewEmpty}
          </Txt>
        ) : data && width > 0 ? (
          <View style={{ height: Math.round((width * 9) / 16) }}>
            <View style={[DRAWN, { transformOrigin: 'top left', transform: [{ scale: width / DRAWN.width }] }]}>
              <DisplayBoard board={{ name: name || texts.editTitle, theme: content.theme, data }} {...DRAWN} now={now} />
            </View>
          </View>
        ) : preview.error ? (
          <View style={styles.empty}>
            <ErrorNotice error={preview.error} onRetry={preview.refresh} />
          </View>
        ) : (
          <Skeleton lines={3} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { borderWidth: 1, borderRadius: radius.control, overflow: 'hidden', marginVertical: space.x2, minHeight: 120 },
  empty: { padding: space.x4 },
});
