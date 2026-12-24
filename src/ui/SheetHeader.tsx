import { X } from '@/ui/icons';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { strings } from '@/i18n';
import { space } from '@/theme/tokens';
import { IconButton } from './Button';
import { Txt } from './Txt';

/** Head of a sheet page: sign or nothing, title, lines of detail, close. */
export function SheetHeader({ lead, title, onClose, children }: { lead?: React.ReactNode; title: string; onClose?: () => void; children?: React.ReactNode }) {
  return (
    <View style={styles.header}>
      {lead}
      <View style={styles.text}>
        <Txt token="title" heading>
          {title}
        </Txt>
        {children}
      </View>
      <IconButton label={strings.common.close} icon={X} onPress={onClose ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: space.x3, marginBottom: space.x3 },
  text: { flex: 1, gap: 2, paddingTop: space.x1 },
});
