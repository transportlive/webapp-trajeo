import { router } from 'expo-router';
import { View } from 'react-native';
import { serverConfig } from '@/features/config';
import { strings } from '@/i18n';
import { legalPages } from '@/i18n/legal.fr';
import { useStore } from '@/lib/store';
import { Divider, ListRow } from '@/ui/Rows';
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
          <View key={page.slug}>
            <ListRow title={page.title} onPress={() => router.push({ pathname: '/legal/[page]', params: { page: page.slug } })} />
            <Divider />
          </View>
        ))}
      {photosEnabled ? <ListRow title={strings.flag.follow} onPress={() => router.push('/notice')} /> : null}
    </Screen>
  );
}
