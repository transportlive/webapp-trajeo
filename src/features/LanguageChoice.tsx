import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { appLanguage, chooseLanguage } from '@/features/language';
import { strings } from '@/i18n';
import { LANGUAGES, LANGUAGE_NAMES } from '@/i18n/language';
import type { Language } from '@/i18n/language';
import { useStore } from '@/lib/store';
import { space } from '@/theme/tokens';
import { Segmented } from '@/ui/Segmented';
import { Notice } from '@/ui/States';

const ID = 'language-choice';
/** The page is drawn again after a choice: the keyboard goes back to where it was. */
let chosenHere = false;

/** Each language under its own name. The whole app follows at once, on the same page. */
export function LanguageChoice() {
  const language = useStore(appLanguage, (state) => state.language);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!chosenHere) return;
    chosenHere = false;
    if (Platform.OS === 'web') document.querySelector<HTMLElement>(`#${ID} [aria-checked="true"]`)?.focus();
  }, []);
  const choose = (next: Language) => {
    setFailed(false);
    chosenHere = true;
    chooseLanguage(next).catch(() => {
      chosenHere = false;
      setFailed(true);
    });
  };
  return (
    <View nativeID={ID} style={styles.block}>
      <Segmented label={strings.profile.language} value={language} options={LANGUAGES.map((value) => ({ value, label: LANGUAGE_NAMES[value], lang: value }))} onChange={choose} />
      {failed ? <Notice text={strings.profile.languageFailed} tone="danger" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({ block: { marginBottom: space.x4 } });
