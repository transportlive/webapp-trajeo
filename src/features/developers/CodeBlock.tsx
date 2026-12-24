import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { strings } from '@/i18n';
import { COPIES, copyText } from '@/lib/copyText';
import { radius, space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { LinkButton } from '@/ui/Button';
import { Meta, Txt } from '@/ui/Txt';
import { Copy } from '@/ui/icons';

/** Text to take elsewhere. It wraps, so that nothing hides beside a narrow screen. */
export function CodeBlock({ text, title, copyLabel }: { text: string; title?: string; copyLabel: string }) {
  const palette = usePalette();
  // Of this very text: another example was not copied.
  const [outcome, setOutcome] = useState<{ text: string; copied: boolean } | null>(null);
  const copy = () =>
    copyText(text).then(
      (copied) => setOutcome(copied ? { text, copied } : null),
      () => setOutcome({ text, copied: false }),
    );
  const shown = outcome?.text === text ? outcome : null;
  return (
    <View style={styles.block}>
      {title ? <Txt token="label">{title}</Txt> : null}
      <View style={[styles.code, { backgroundColor: palette.sunken }]}>
        <Txt selectable token="meta" style={styles.mono}>
          {text}
        </Txt>
      </View>
      <LinkButton label={COPIES ? copyLabel : strings.developers.share} icon={Copy} onPress={() => void copy()} />
      <View accessibilityLiveRegion="polite">
        {shown ? <Meta color={shown.copied ? 'ok' : 'danger'}>{shown.copied ? strings.developers.copied : strings.developers.notCopied}</Meta> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { marginTop: space.x2, gap: space.x1 },
  code: { padding: space.x3, borderRadius: radius.control },
  mono: { fontFamily: 'monospace', fontSize: 13 },
});
