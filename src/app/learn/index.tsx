import { router } from 'expo-router';
import { Check } from '@/ui/icons';
import { View } from 'react-native';
import { openLine } from '@/features/navigation';
import { network } from '@/features/network';
import { learning } from '@/features/preferences';
import { strings } from '@/i18n';
import { learnPages } from '@/i18n/learn.fr';
import { useStore } from '@/lib/store';
import { space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { Button, LinkButton } from '@/ui/Button';
import { Divider, ListRow, RouteRow, SectionTitle } from '@/ui/Rows';
import { MascotNote } from '@/ui/MascotNote';
import { Screen } from '@/ui/Screen';
import { Txt } from '@/ui/Txt';

export default function LearnScreen() {
  const palette = usePalette();
  const { readPages, discovered } = useStore(learning, (state) => state);
  const byId = useStore(network, (state) => state.byId);
  return (
    <Screen>
      <MascotNote>
        <Txt color="inkSecondary">{strings.learn.intro}</Txt>
      </MascotNote>
      {learnPages.map((page) => {
        const read = readPages.includes(page.slug);
        return (
          <View key={page.slug}>
            <ListRow
              title={page.title}
              detail={page.summary}
              label={[page.title, page.summary, read && strings.learn.read].filter(Boolean).join(', ')}
              trail={read ? <Check size={20} strokeWidth={2.25} color={palette.ok} /> : undefined}
              onPress={() => router.push({ pathname: '/learn/[slug]', params: { slug: page.slug } })}
            />
            <Divider />
          </View>
        );
      })}
      <SectionTitle
        action={discovered.length ? <LinkButton label={strings.learn.clear} onPress={() => learning.set({ discovered: [], taken: [] })} /> : undefined}
      >
        {strings.learn.discovered}
      </SectionTitle>
      <Txt token="bodyStrong">{strings.learn.discoveredCount(discovered.length)}</Txt>
      <Txt token="meta" color="inkSecondary">
        {strings.learn.discoveredNote}
      </Txt>
      {discovered.map((id) => {
        const route = byId.get(id);
        return route ? (
          <View key={id}>
            <RouteRow route={route} onPress={(item) => openLine(item.id)} />
            <Divider />
          </View>
        ) : null;
      })}
      <Button label={strings.learn.discover} onPress={() => router.push('/search')} style={{ marginTop: space.x4 }} />
    </Screen>
  );
}
