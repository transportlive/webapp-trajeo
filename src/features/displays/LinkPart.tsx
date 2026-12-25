import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { api } from '@/api';
import { WEB_ORIGIN } from '@/config';
import { CodeBlock } from '@/features/developers/CodeBlock';
import { openOutside } from '@/features/navigation';
import { strings } from '@/i18n';
import { displayLink } from '@/lib/display';
import { formatDate, formatIsoDay } from '@/lib/time';
import type { Board } from '@/models/board';
import { space } from '@/theme/tokens';
import { Button, ButtonRow } from '@/ui/Button';
import { SectionTitle } from '@/ui/Rows';
import { ErrorNotice, Notice } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';
import { ExternalLink } from '@/ui/icons';

const texts = strings.screens;
const origin = () => (Platform.OS === 'web' ? window.location.origin : WEB_ORIGIN);

/** The link of a screen: made, replaced, cut. Its secret is only here, and gone with the page. */
export function LinkPart({ board, onChanged }: { board: Board; onChanged: (board: Board) => void }) {
  const [secret, setSecret] = useState<string | null>(null);
  const [busy, setBusy] = useState<'make' | 'cut' | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [cut, setCut] = useState(false);
  const { link } = board;
  const run = async (what: 'make' | 'cut', work: () => Promise<void>) => {
    setBusy(what);
    setError(null);
    setCut(false);
    try {
      await work();
    } catch (caught) {
      setError(caught);
    }
    setBusy(null);
  };
  const make = () =>
    run('make', async () => {
      const made = await api.makeBoardLink(board.id);
      setSecret(made.secret);
      onChanged(made.board);
    });
  const revoke = () =>
    run('cut', async () => {
      await api.revokeBoardLink(board.id);
      setSecret(null);
      setCut(true);
      onChanged({ ...board, link: null });
    });
  const address = secret && displayLink(origin(), secret);
  return (
    <View style={styles.part}>
      <SectionTitle>{texts.link}</SectionTitle>
      {link ? (
        <Meta>{[texts.linkMade(formatDate(link.createdAt)), link.on ? texts.on : texts.lastUsed(link.lastUsedDate && formatIsoDay(link.lastUsedDate))].join(' · ')}</Meta>
      ) : (
        <Txt color="inkSecondary">{texts.linkNone}</Txt>
      )}
      <View accessibilityLiveRegion="polite">{cut ? <Notice text={texts.revoked} tone="ok" /> : null}</View>
      {address ? (
        <>
          <Notice text={texts.once} />
          <CodeBlock text={address} copyLabel={texts.copyLink} />
          <Button label={texts.openLink} icon={ExternalLink} onPress={() => void openOutside(address)} />
        </>
      ) : null}
      {link ? <Meta>{texts.renewNote}</Meta> : null}
      {error ? <ErrorNotice error={error} /> : null}
      <ButtonRow>
        <Button label={link ? texts.renewLink : texts.makeLink} kind={link ? 'secondary' : 'primary'} busy={busy === 'make'} onPress={() => void make()} />
        {link ? <Button label={texts.revokeLink} kind="danger" busy={busy === 'cut'} onPress={() => void revoke()} /> : null}
      </ButtonRow>
      <Meta>{texts.howTo}</Meta>
    </View>
  );
}

const styles = StyleSheet.create({ part: { gap: space.x3 } });
