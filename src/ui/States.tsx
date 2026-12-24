import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ApiError, NetworkError, isFull } from '@/api/client';
import { strings } from '@/i18n';
import { radius, space } from '@/theme/tokens';
import type { Palette } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { LinkButton } from './Button';
import { Txt } from './Txt';

/**
 * User-facing text of an error. The server message is for developers only.
 * `full`: what to say when the list that was being added to has reached its limit.
 */
export function errorText(error: unknown, full?: string): string {
  if (full && isFull(error)) return full;
  if (error instanceof NetworkError) return strings.errors.network;
  // Only read once the app has given up trying by itself.
  if (error instanceof ApiError && error.status === 503) return strings.errors.busy(error.retryAfter);
  if (error instanceof ApiError && error.status === 429 && error.retryAfter) return strings.errors.tooMany(error.retryAfter);
  if (error instanceof ApiError) return strings.errors.byCode[error.code] ?? strings.errors.generic;
  return strings.errors.generic;
}

/** Message inside the area it concerns, never a full screen. */
export function Notice({ text, tone = 'inkSecondary', action, onAction }: {
  text: string;
  tone?: keyof Palette;
  action?: string;
  onAction?: () => void;
}) {
  const palette = usePalette();
  return (
    <View accessibilityLiveRegion="polite" style={[styles.notice, { borderLeftColor: palette[tone] }]}>
      <Txt color={tone === 'inkSecondary' ? 'ink' : tone}>{text}</Txt>
      {action && onAction ? <LinkButton label={action} onPress={onAction} /> : null}
    </View>
  );
}

export function ErrorNotice({ error, full, onRetry }: { error: unknown; full?: string; onRetry?: () => void }) {
  // Asking again cannot bring back what the server says does not exist.
  const useless = error instanceof ApiError && error.status === 404;
  return <Notice text={errorText(error, full)} tone="danger" action={onRetry && !useless ? strings.common.retry : undefined} onAction={onRetry} />;
}

/** What stands in for the content of a resource until it has some. An older content stays: its page tells the age. */
export function Pending({ resource: { data, error, refresh }, lines }: {
  resource: { data?: unknown; error: unknown; refresh: () => void };
  lines?: number;
}) {
  if (data) return null;
  return error ? <ErrorNotice error={error} onRetry={refresh} /> : <Skeleton lines={lines} />;
}

/** Still grey lines, shown only when loading takes longer than 300 ms. */
export function Skeleton({ lines = 4 }: { lines?: number }) {
  const palette = usePalette();
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), 300);
    return () => clearTimeout(timer);
  }, []);
  return (
    <View accessible accessibilityLabel={strings.common.loading} accessibilityState={{ busy: true }} style={styles.skeleton}>
      {visible
        ? Array.from({ length: lines }, (_, index) => (
            <View key={index} style={styles.skeletonRow}>
              <View style={[styles.block, { width: 40, height: 28, backgroundColor: palette.sunken }]} />
              <View style={[styles.block, { width: `${70 - (index % 3) * 12}%`, height: 16, backgroundColor: palette.sunken }]} />
            </View>
          ))
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  notice: { borderLeftWidth: 3, paddingLeft: space.x3, paddingVertical: space.x2, marginVertical: space.x2 },
  skeleton: { minHeight: 120 },
  skeletonRow: { flexDirection: 'row', alignItems: 'center', gap: space.x3, height: 52 },
  block: { borderRadius: radius.sign },
});
