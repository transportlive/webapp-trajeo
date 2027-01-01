import { StyleSheet, View } from 'react-native';
import { strings } from '@/i18n';
import { space } from '@/theme/tokens';
import { Button, ButtonRow } from '@/ui/Button';

/** From page to page of a list. `pages` holds the cursors already seen, the present one last. */
export function Pages({ pages, next, onChange }: { pages: string[]; next: string | null | undefined; onChange: (pages: string[]) => void }) {
  if (!next && pages.length === 0) return null;
  return (
    <View style={styles.pages}>
      <ButtonRow>
        {pages.length ? <Button label={strings.admin.newer} onPress={() => onChange(pages.slice(0, -1))} /> : null}
        {next ? <Button label={strings.admin.older} onPress={() => onChange([...pages, next])} /> : null}
      </ButtonRow>
    </View>
  );
}

const styles = StyleSheet.create({ pages: { marginTop: space.x3 } });
