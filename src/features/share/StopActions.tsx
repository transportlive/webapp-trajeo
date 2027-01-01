import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { siteOrigin } from '@/features/displays/page';
import { strings } from '@/i18n';
import { shareLink } from '@/lib/shareLink';
import type { Shared } from '@/lib/shareLink';
import { stopLink } from '@/lib/stopLink';
import { radius, space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { ButtonRow, IconButton } from '@/ui/Button';
import { Share2 } from '@/ui/icons';
import { Meta, Txt } from '@/ui/Txt';

const CONFIRMATION_MS = 5_000;

/** The buttons of a stop, the last one to share it, and under them what became of its link. */
export function StopActions({ id, name, children }: { id: string; name: string; children: React.ReactNode }) {
  const palette = usePalette();
  // `time`: a second copy is confirmed as long as the first.
  const [outcome, setOutcome] = useState<{ what: Shared; time: number } | null>(null);
  useEffect(() => {
    if (outcome?.what !== 'copied') return;
    const timer = setTimeout(() => setOutcome(null), CONFIRMATION_MS);
    return () => clearTimeout(timer);
  }, [outcome]);
  const link = stopLink(siteOrigin(), id);
  const share = () => void shareLink(link, name).then((what) => setOutcome({ what, time: Date.now() }));
  return (
    <View>
      <ButtonRow>
        {children}
        <View style={[styles.share, { borderColor: palette.lineControl }]}>
          <IconButton label={strings.share.stop} icon={Share2} onPress={share} />
        </View>
      </ButtonRow>
      <View accessibilityLiveRegion="polite">
        {outcome?.what === 'copied' ? (
          <Meta color="ok" style={styles.outcome}>
            {strings.share.copied}
          </Meta>
        ) : null}
        {outcome?.what === 'refused' ? (
          <View style={styles.outcome}>
            <Meta color="danger">{strings.share.refused}</Meta>
            <Txt selectable token="meta" accessibilityLabel={`${strings.share.byHand}\u00a0: ${link}`} style={[styles.link, { backgroundColor: palette.sunken }]}>
              {link}
            </Txt>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // The border is outside the 44 px of the button.
  share: { borderWidth: 1, borderRadius: radius.control },
  outcome: { marginTop: space.x2, gap: space.x1 },
  link: { padding: space.x3, borderRadius: radius.control },
});
