import { X } from '@/ui/icons';
import { StyleSheet, View } from 'react-native';
import { usePageTitle } from '@/lib/pageTitle';
import { strings } from '@/i18n';
import { space } from '@/theme/tokens';
import { IconButton } from './Button';
import { useSheet } from './Sheet';
import { Txt } from './Txt';

/** Head of a sheet page: sign or nothing, title, lines of detail, close. */
export function SheetHeader({ lead, title, pageTitle = title, children }: {
  lead?: React.ReactNode;
  title: string;
  /** For the tab of the browser, when the title needs the sign beside it. */
  pageTitle?: string;
  children?: React.ReactNode;
}) {
  const { close } = useSheet();
  usePageTitle(pageTitle);
  return (
    <View style={styles.header}>
      {lead}
      <View style={styles.text}>
        <Txt token="title" heading>
          {title}
        </Txt>
        {children}
      </View>
      <IconButton label={strings.common.close} icon={X} onPress={close} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: space.x3, marginBottom: space.x3 },
  text: { flex: 1, gap: 2, paddingTop: space.x1 },
});
