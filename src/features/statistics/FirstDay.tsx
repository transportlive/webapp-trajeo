import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api';
import { useResource } from '@/api/resource';
import { strings } from '@/i18n';
import type { StatisticsRange } from '@/models/statistics';
import { space } from '@/theme/tokens';
import { MascotNote } from '@/ui/MascotNote';
import { Button } from '@/ui/Button';
import { Txt } from '@/ui/Txt';

/** Before the first whole day: what is known now, and when the rest comes. Nothing is made up to fill the page. */
export function FirstDay({ range }: { range: StatisticsRange }) {
  const texts = strings.statistics;
  const { data } = useResource('open/stats', api.stats, { staleMs: 15_000, pollMs: 30_000 });
  return (
    <View>
      <MascotNote>
        <Txt token="title" heading>
          {range.collecting ? texts.firstDayTitle : texts.emptyTitle}
        </Txt>
      </MascotNote>
      <Txt>{range.collecting ? texts.firstDay : texts.empty}</Txt>
      <Txt style={styles.next}>{texts.later}</Txt>
      {data && data.measured > 0 ? (
        <View accessible style={styles.now}>
          <Txt token="label">{texts.now}</Txt>
          <Txt token="heading">{texts.nowText(Math.round((data.onTime / data.measured) * 100), data.measured)}</Txt>
        </View>
      ) : null}
      <Button label={texts.seeNow} onPress={() => router.push('/network')} style={styles.now} />
    </View>
  );
}

const styles = StyleSheet.create({ next: { marginTop: space.x3 }, now: { marginTop: space.x5 } });
