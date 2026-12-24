import { router } from 'expo-router';
import { Check } from '@/ui/icons';
import { openLine } from '@/features/navigation';
import { network } from '@/features/network';
import { learning } from '@/features/preferences';
import { strings } from '@/i18n';
import { learnPages } from '@/i18n/fr/learnPages';
import { useStore } from '@/lib/store';
import { space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { Button, LinkButton } from '@/ui/Button';
import { Divided, ListRow, SectionTitle } from '@/ui/Rows';
import { RouteRow } from '@/features/transit/RouteRow';
import { MascotNote } from '@/ui/MascotNote';
import { Screen } from '@/ui/Screen';
import { Meta, Txt } from '@/ui/Txt';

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
          <Divided key={page.slug}>
            <ListRow
              title={page.title}
              detail={page.summary}
              label={[page.title, page.summary, read && strings.learn.read].filter(Boolean).join(', ')}
              trail={read ? <Check size={20} strokeWidth={2.25} color={palette.ok} /> : undefined}
              onPress={() => router.push({ pathname: '/learn/[slug]', params: { slug: page.slug } })}
            />
          </Divided>
        );
      })}
      <SectionTitle
        action={discovered.length ? <LinkButton label={strings.learn.clear} onPress={() => learning.set({ discovered: [], taken: [] })} /> : undefined}
      >
        {strings.learn.discovered}
      </SectionTitle>
      <Txt token="bodyStrong">{strings.learn.discoveredCount(discovered.length)}</Txt>
      <Meta>
        {strings.learn.discoveredNote}
      </Meta>
      {discovered.map((id) => {
        const route = byId.get(id);
        return route ? (
          <Divided key={id}>
            <RouteRow route={route} onPress={(item) => openLine(item.id)} />
          </Divided>
        ) : null;
      })}
      <Button label={strings.learn.discover} onPress={() => router.push('/search')} style={{ marginTop: space.x4 }} />
    </Screen>
  );
}
