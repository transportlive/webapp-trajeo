import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { strings } from '@/i18n';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { PeekArea } from '@/ui/Sheet';
import { SheetHeader } from '@/ui/SheetHeader';
import { Skeleton } from '@/ui/States';
import { Txt } from '@/ui/Txt';

/** In place of a player that the service does not offer: what is left to see, and the way there. */
export function NoFilm({ title, text = strings.past.noFilm, pending }: { title: string; text?: string; pending: boolean }) {
  if (pending) {
    return (
      <PeekArea>
        <Skeleton lines={2} />
      </PeekArea>
    );
  }
  return (
    <PeekArea>
      <SheetHeader title={title} />
      <Txt>{text}</Txt>
      <View style={styles.actions}>
        <Button label={strings.zone.open} kind="primary" onPress={() => router.replace('/zone')} />
        <Button label={strings.past.back} onPress={() => router.dismissTo('/')} />
      </View>
    </PeekArea>
  );
}

const styles = StyleSheet.create({ actions: { marginTop: space.x4, gap: space.x2 } });
