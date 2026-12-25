import { useLocalSearchParams } from 'expo-router';
import { ExternalLink } from '@/ui/icons';
import { StyleSheet, View } from 'react-native';
import { MAP_ATTRIBUTION, PUBLISHER, TERMS_VERSION } from '@/config';
import type { PublisherIdentity } from '@/config';
import { NetworkAttributions } from '@/features/Attributions';
import { openOutside } from '@/features/navigation';
import { usePageTitle } from '@/lib/pageTitle';
import { useAddressAttribution } from '@/features/places';
import { legalPages, strings } from '@/i18n';
import { space } from '@/theme/tokens';
import { LinkButton } from '@/ui/Button';
import { SectionTitle } from '@/ui/Rows';
import { Screen } from '@/ui/Screen';
import { Notice } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

const FIELDS = Object.keys(strings.legal.fields) as (keyof PublisherIdentity)[];
const OPTIONAL: (keyof PublisherIdentity)[] = ['vatNumber'];

/** Empty fields are shown as missing: company data is never made up. */
function Publisher() {
  return (
    <View>
      {FIELDS.filter((key) => PUBLISHER[key] || !OPTIONAL.includes(key)).map((key) => (
        <View key={key} style={styles.field}>
          <Txt token="label" color="inkSecondary">
            {strings.legal.fields[key]}
          </Txt>
          <Txt selectable color={PUBLISHER[key] ? 'ink' : 'danger'}>
            {PUBLISHER[key] || strings.legal.missing}
          </Txt>
        </View>
      ))}
    </View>
  );
}

function Sources() {
  const addresses = useAddressAttribution();
  return (
    <View>
      <SectionTitle>{strings.sources.feed}</SectionTitle>
      <NetworkAttributions />
      <Txt>{strings.sources.modified}</Txt>
      <SectionTitle>{strings.sources.addresses}</SectionTitle>
      <Txt>{addresses}</Txt>
      <SectionTitle>{strings.sources.basemap}</SectionTitle>
      {MAP_ATTRIBUTION.map(({ label, url }) => (
        <LinkButton key={url} label={label} role="link" icon={ExternalLink} hint={strings.common.opensOutside} onPress={() => void openOutside(url)} />
      ))}
      <SectionTitle>{strings.sources.assets}</SectionTitle>
      <Txt>{strings.sources.font}</Txt>
      <Txt>{strings.sources.icons}</Txt>
    </View>
  );
}

export default function LegalPageScreen() {
  const { page: slug } = useLocalSearchParams<{ page: string }>();
  const page = legalPages.find((item) => item.slug === slug);
  usePageTitle(page?.title);
  if (!page) {
    return (
      <Screen>
        <Notice text={strings.errors.notFound} />
      </Screen>
    );
  }
  const identified = slug === 'mentions' || slug === 'privacy';
  return (
    <Screen>
      <Txt token="title" heading>
        {page.title}
      </Txt>
      {strings.legal.translated ? <Notice text={strings.legal.translated} /> : null}
      {identified ? <Publisher /> : null}
      {slug === 'sources' ? <Sources /> : null}
      {page.sections.map((section) => (
        <View key={section.title}>
          <SectionTitle>{section.title}</SectionTitle>
          {section.paragraphs.map((paragraph) => (
            <Txt key={paragraph} style={styles.paragraph}>
              {paragraph}
            </Txt>
          ))}
        </View>
      ))}
      {slug === 'sources' ? null : (
        <Meta style={styles.paragraph}>
          {strings.legal.version(TERMS_VERSION)}
        </Meta>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  field: { marginTop: space.x3 },
  paragraph: { marginBottom: space.x3 },
});
