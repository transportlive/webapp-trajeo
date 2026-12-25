import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api';
import { strings } from '@/i18n';
import { formatIsoDay } from '@/lib/time';
import type { Board } from '@/models/board';
import type { Television } from '@/models/television';
import { space } from '@/theme/tokens';
import { Button, ButtonRow, LinkButton } from '@/ui/Button';
import { Divided, SectionTitle } from '@/ui/Rows';
import { ErrorNotice, Notice } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';
import { spokenAddress } from './page';

const texts = strings.televisions;
const stateOf = ({ on, lastUsedDate }: Television) => (on ? texts.state.on : lastUsedDate ? texts.last(formatIsoDay(lastUsedDate)) : texts.state.never);

function Line({ television, onDisconnect }: { television: Television; onDisconnect: () => Promise<void> }) {
  const { name } = television;
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const disconnect = async () => {
    setBusy(true);
    try {
      await onDisconnect();
    } catch (caught) {
      setError(caught);
      setBusy(false);
    }
  };
  return (
    <Divided>
      <View style={styles.line}>
        <View style={styles.text}>
          <Txt token="bodyStrong">{name}</Txt>
          <Meta>{stateOf(television)}</Meta>
        </View>
        {asking ? null : <Button label={texts.disconnectShort} spoken={texts.disconnect(name)} onPress={() => setAsking(true)} style={styles.button} />}
      </View>
      {asking ? (
        <View style={styles.ask}>
          <Txt>{texts.disconnectNote(name)}</Txt>
          {error ? <ErrorNotice error={error} /> : null}
          <ButtonRow>
            <Button label={texts.disconnect(name)} kind="danger" busy={busy} onPress={() => void disconnect()} />
            <Button label={strings.common.cancel} onPress={() => setAsking(false)} />
          </ButtonRow>
        </View>
      ) : null}
    </Divided>
  );
}

/** The televisions of a board, each connected with its own code and disconnected alone. */
export function TelevisionsPart({ board, onChanged }: { board: Board; onChanged: (board: Board) => void }) {
  const [gone, setGone] = useState(false);
  const { televisions } = board;
  const disconnect = async (televisionId: string) => {
    await api.disconnectTelevision(board.id, televisionId);
    setGone(true);
    onChanged({ ...board, televisions: televisions.filter(({ id }) => id !== televisionId) });
  };
  return (
    <View style={styles.part}>
      <SectionTitle>{texts.title}</SectionTitle>
      {televisions.length ? null : <Txt color="inkSecondary">{texts.none}</Txt>}
      {gone ? <Notice text={texts.disconnected} tone="ok" /> : null}
      <View>
        {televisions.map((television) => (
          <Line key={television.id} television={television} onDisconnect={() => disconnect(television.id)} />
        ))}
      </View>
      <Button label={texts.connect} kind="primary" onPress={() => router.push({ pathname: '/boards/connect', params: { board: board.id } })} />
      <Meta>{texts.how(spokenAddress('/tv'))}</Meta>
      {televisions.length ? <Meta>{texts.unused}</Meta> : null}
    </View>
  );
}

/** For the pages that only need the way in. */
export const ConnectLink = () => <LinkButton label={texts.connect} onPress={() => router.push('/boards/connect')} />;

const styles = StyleSheet.create({
  part: { gap: space.x3 },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.x3, paddingVertical: space.x2 },
  text: { flex: 1, minWidth: 160 },
  button: { flexGrow: 0 },
  ask: { gap: space.x2, paddingBottom: space.x3 },
});
