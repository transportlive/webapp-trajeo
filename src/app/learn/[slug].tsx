import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import type { Route } from '@/api/types';
import { goBack, openLine } from '@/features/navigation';
import { network } from '@/features/network';
import { learning, markPageRead } from '@/features/preferences';
import { strings } from '@/i18n';
import { learnPages } from '@/i18n/learn.fr';
import { zoneOf } from '@/lib/network';
import { useStore } from '@/lib/store';
import { onSign, palettes, radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { LineSign } from '@/ui/LineSign';
import { Divider, ListRow } from '@/ui/Rows';
import { Screen } from '@/ui/Screen';
import { Notice } from '@/ui/States';
import { Txt } from '@/ui/Txt';

/** The signs of the map, drawn at reading size. */
function SignLegend() {
  const samples: { gap: string; color: string; border: string; meaning: string }[] = [
    { gap: '', color: onSign.plain, border: 'transparent', meaning: strings.delay.onTime },
    { gap: '+6', color: onSign.late, border: 'transparent', meaning: strings.delay.late(6) },
    { gap: '+14', color: onSign.late, border: onSign.late, meaning: strings.delay.late(14) },
    { gap: '‹2', color: onSign.early, border: 'transparent', meaning: strings.delay.early(2) },
    { gap: '', color: onSign.plain, border: palettes.light.lineControl, meaning: strings.delay.unmeasured },
  ];
  return (
    <View style={styles.legend}>
      {samples.map(({ gap, color, border, meaning }) => (
        <View key={meaning} accessible accessibilityLabel={`48 ${gap} : ${meaning}`} style={styles.legendRow}>
          <View style={[styles.sign, { backgroundColor: palettes.light.signBody, borderColor: border }]}>
            <Txt token="signM" style={{ color: '#FFCD00' }}>
              48
            </Txt>
            {gap ? (
              <Txt token="signM" style={{ color }}>
                {gap}
              </Txt>
            ) : null}
          </View>
          <Txt>{meaning}</Txt>
        </View>
      ))}
    </View>
  );
}

function RouteExamples({ filter }: { filter: (route: Route) => boolean }) {
  const routes = useStore(network, (state) => state.items);
  return routes
    .filter(filter)
    .slice(0, 8)
    .map((route) => (
      <View key={route.id}>
        <ListRow lead={<LineSign route={route} />} title={route.longName} detail={zoneOf(route.id)} onPress={() => openLine(route.id)} />
        <Divider />
      </View>
    ));
}

export default function LearnPageScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const page = learnPages.find((item) => item.slug === slug);
  const read = useStore(learning, (state) => state.readPages.includes(slug));
  if (!page) {
    return (
      <Screen>
        <Notice text={strings.errors.notFound} />
      </Screen>
    );
  }
  return (
    <Screen>
      <Txt token="title" heading>
        {page.title}
      </Txt>
      {slug === 'lire-une-girouette' ? <SignLegend /> : null}
      {page.paragraphs.map((paragraph) => (
        <Txt key={paragraph} style={styles.paragraph}>
          {paragraph}
        </Txt>
      ))}
      {slug === 'pourquoi-plusieurs-lignes-25' ? <RouteExamples filter={(route) => route.shortName === '25'} /> : null}
      {slug === 'e-comme-express' ? <RouteExamples filter={(route) => /^E\d/.test(route.shortName)} /> : null}
      <Button
        label={read ? strings.learn.doneAlready : strings.learn.done}
        kind="primary"
        selected={read ? true : undefined}
        onPress={() => {
          markPageRead(slug);
          goBack('/learn');
        }}
        style={styles.done}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  paragraph: { marginTop: space.x3 },
  legend: { gap: space.x3, marginTop: space.x4 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: space.x4 },
  sign: { minWidth: 96, minHeight: 36, borderWidth: 2, borderRadius: radius.sign, flexDirection: 'row', gap: space.x2, alignItems: 'center', justifyContent: 'center' },
  done: { marginTop: space.x5 },
});
