import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { strings } from '@/i18n';
import { shareLink } from '@/lib/shareLink';
import type { Shared } from '@/lib/shareLink';
import { radius, space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { Meta, Txt } from '@/ui/Txt';

const CONFIRMATION_MS = 5_000;

/** Gives a link to the system, and says what became of it. */
export function useShare(link: string, title: string) {
  // `time`: a second copy is confirmed as long as the first.
  const [outcome, setOutcome] = useState<{ what: Shared; time: number } | null>(null);
  useEffect(() => {
    if (outcome?.what !== 'copied') return;
    const timer = setTimeout(() => setOutcome(null), CONFIRMATION_MS);
    return () => clearTimeout(timer);
  }, [outcome]);
  const share = () => void shareLink(link, title).then((what) => setOutcome({ what, time: Date.now() }));
  return { share, outcome: outcome?.what ?? null };
}

/** Under the buttons. `label` names the link to a screen reader when it has to be copied by hand. */
export function ShareOutcome({ outcome, link, label }: { outcome: Shared | null; link: string; label: string }) {
  const palette = usePalette();
  return (
    <View accessibilityLiveRegion="polite">
      {outcome === 'copied' ? (
        <Meta color="ok" style={styles.outcome}>
          {strings.share.copied}
        </Meta>
      ) : null}
      {outcome === 'refused' ? (
        <View style={styles.outcome}>
          <Meta color="danger">{strings.share.refused}</Meta>
          <Txt selectable token="meta" accessibilityLabel={`${label}\u00a0: ${link}`} style={[styles.link, { backgroundColor: palette.sunken }]}>
            {link}
          </Txt>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  outcome: { marginTop: space.x2, gap: space.x1 },
  link: { padding: space.x3, borderRadius: radius.control },
});
