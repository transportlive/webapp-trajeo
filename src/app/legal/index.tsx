import { router } from 'expo-router';
import { serverConfig } from '@/features/config';
import { strings } from '@/i18n';
import { legalPages } from '@/i18n/fr/legalPages';
import { useStore } from '@/lib/store';
import { Divided, ListRow } from '@/ui/Rows';
import { Screen } from '@/ui/Screen';
import { Txt } from '@/ui/Txt';

export default function LegalIndexScreen() {
  const photosEnabled = useStore(serverConfig, (state) => state.config?.photosEnabled ?? false);
  return (
    <Screen>
      <Txt token="bodyStrong">{strings.independence}</Txt>
      {legalPages
        .filter((page) => photosEnabled || page.slug !== 'photos')
        .map((page) => (
          <Divided key={page.slug}>
            <ListRow title={page.title} onPress={() => router.push({ pathname: '/legal/[page]', params: { page: page.slug } })} />
          </Divided>
        ))}
      {photosEnabled ? <ListRow title={strings.flag.follow} onPress={() => router.push('/notice')} /> : null}
    </Screen>
  );
}
