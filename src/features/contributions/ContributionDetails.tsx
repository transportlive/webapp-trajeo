import { StyleSheet, View } from 'react-native';
import { strings } from '@/i18n';
import type { Contribution } from '@/models/contribution';
import { space } from '@/theme/tokens';
import { Meta, Txt } from '@/ui/Txt';

const texts = strings.contributions;

/** A word that this version of the app does not know is shown as it is. */
const named = (names: Record<string, string>, words: string[]) => words.map((word) => names[word] ?? word).join(', ') || texts.notGiven;

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View accessible accessibilityLabel={`${label} : ${value}`}>
      <Meta>{label}</Meta>
      <Txt selectable>{value}</Txt>
    </View>
  );
}

/** What was typed on the site, as plain text. */
export function ContributionDetails({ contribution }: { contribution: Contribution }) {
  const { fields } = texts;
  return (
    <View style={styles.lines}>
      {contribution.kind === 'person' ? (
        <>
          <Line label={fields.github} value={contribution.github} />
          <Line label={fields.wishes} value={named(texts.wishes, contribution.wishes)} />
          <Line label={fields.languages} value={named(texts.languages, contribution.languages)} />
        </>
      ) : (
        <>
          <Line label={fields.sector} value={named(texts.sectors, [contribution.sector])} />
          <Line label={fields.contact} value={contribution.contact} />
          <Line label={fields.request} value={named(texts.requests, [contribution.request])} />
        </>
      )}
      <Line label={fields.email} value={contribution.email ?? texts.noEmail} />
      <Line label={fields.language} value={named(texts.languages, [contribution.language])} />
      <Line label={fields.message} value={contribution.message} />
    </View>
  );
}

const styles = StyleSheet.create({ lines: { gap: space.x3 } });
