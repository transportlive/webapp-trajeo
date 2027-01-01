import { StyleSheet, View } from 'react-native';
import { siteOrigin } from '@/features/displays/page';
import { strings } from '@/i18n';
import { stopLink } from '@/lib/stopLink';
import { radius } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { ButtonRow, IconButton } from '@/ui/Button';
import { Share2 } from '@/ui/icons';
import { ShareOutcome, useShare } from './ShareOutcome';

/** The buttons of a stop, the last one to share it, and under them what became of its link. */
export function StopActions({ id, name, children }: { id: string; name: string; children: React.ReactNode }) {
  const palette = usePalette();
  const link = stopLink(siteOrigin(), id);
  const { share, outcome } = useShare(link, name);
  return (
    <View>
      <ButtonRow>
        {children}
        <View style={[styles.share, { borderColor: palette.lineControl }]}>
          <IconButton label={strings.share.stop} icon={Share2} onPress={share} />
        </View>
      </ButtonRow>
      <ShareOutcome outcome={outcome} link={link} label={strings.share.byHand} />
    </View>
  );
}

const styles = StyleSheet.create({
  // The border is outside the 44 px of the button.
  share: { borderWidth: 1, borderRadius: radius.control },
});
