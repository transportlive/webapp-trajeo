import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { session } from '@/api/session';
import { useFilm } from '@/features/film';
import { strings } from '@/i18n';
import { useStore } from '@/lib/store';
import { space } from '@/theme/tokens';
import { Button, ButtonRow } from '@/ui/Button';
import { MascotNote } from '@/ui/MascotNote';
import { Divided, ListRow } from '@/ui/Rows';
import { Screen } from '@/ui/Screen';
import { Skeleton } from '@/ui/States';
import { Txt } from '@/ui/Txt';

/** The pages of the dashboard need an account: it is asked for before anything is typed. */
export function ForMembers({ children }: { children: React.ReactNode }) {
  const status = useStore(session, (state) => state.status);
  if (status === 'signedIn') return children;
  return status === 'unknown' ? (
    <Screen>
      <Skeleton />
    </Screen>
  ) : (
    <SignedOut />
  );
}

function SignedOut() {
  const film = useFilm();
  return (
    <Screen>
      <MascotNote>
        <Txt token="heading">{strings.board.signedOut}</Txt>
      </MascotNote>
      <View style={styles.list}>
        {strings.board.signedOutList.map((text) => (
          <Divided key={text}>
            <ListRow title={text} />
          </Divided>
        ))}
      </View>
      <Txt color="inkSecondary" style={styles.block}>
        {strings.board.signedOutFree(film !== 'none')}
      </Txt>
      <View style={styles.block}>
        <ButtonRow>
          <Button label={strings.profile.signIn} onPress={() => router.push('/account/sign-in')} />
          <Button label={strings.profile.register} onPress={() => router.push('/account/register')} />
        </ButtonRow>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { marginTop: space.x5 },
  block: { marginTop: space.x4 },
});
