import { router } from 'expo-router';
import { ExternalLink } from '@/ui/icons';
import { StyleSheet, View } from 'react-native';
import { absoluteUrl } from '@/api/client';
import { api } from '@/api';
import type { Dataset } from '@/models/openData';
import { NetworkAttributions } from '@/features/Attributions';
import { openOutside } from '@/features/navigation';
import { strings } from '@/i18n';
import { colon, formatNumber, numberFormat } from '@/i18n/formats';
import { useResource } from '@/api/resource';
import { formatDate, formatMonth } from '@/lib/time';
import { radius, space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { LinkButton } from '@/ui/Button';
import { Divider, SectionTitle } from '@/ui/Rows';
import { Screen } from '@/ui/Screen';
import { Notice, Pending } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

const megabytes = numberFormat({ maximumFractionDigits: 1 });
const formatBytes = (bytes: number) =>
  bytes < 1_000_000
    ? strings.data.kilobytes(formatNumber(Math.max(1, Math.round(bytes / 1000))))
    : strings.data.megabytes(megabytes.format(bytes / 1_000_000));

/** The app has its own text for the kinds it knows. */
function describeDataset({ id, kind, period, title, method, attribution }: Dataset) {
  const known = kind === 'punctuality' || id.startsWith('punctuality') ? /\d{4}-\d{2}/.exec(period) : null;
  return {
    title: known ? strings.data.punctuality.title(formatMonth(known[0])) : title,
    method: known ? strings.data.punctuality.method : method,
    attribution: attribution.replace(/^Source: /, `${strings.data.source}${colon()} `),
  };
}

function DatasetBlock({ dataset }: { dataset: Dataset }) {
  const text = describeDataset(dataset);
  return (
    <View style={styles.dataset}>
      <Txt token="bodyStrong">{text.title}</Txt>
      <Meta>
        {`${strings.data.period}${colon()} ${dataset.period} · ${dataset.format} · ${formatBytes(dataset.bytes)}`}
      </Meta>
      <Meta>
        {`${strings.data.updated}${colon()} ${formatDate(dataset.updatedAt)} · ${strings.data.license}${colon()} ${dataset.license}`}
      </Meta>
      <Txt token="meta">{`${strings.data.method}${colon()} ${text.method}`}</Txt>
      <Meta>
        {text.attribution}
      </Meta>
      <LinkButton label={strings.data.download} role="link" icon={ExternalLink} hint={strings.common.opensOutside} onPress={() => void openOutside(absoluteUrl(dataset.url))} />
      <Divider />
    </View>
  );
}

export default function OpenDataScreen() {
  const palette = usePalette();
  const datasets = useResource('open/datasets', api.datasets, { staleMs: 300_000 });
  return (
    <Screen>
      <Txt>{strings.data.intro}</Txt>
      <SectionTitle>{strings.data.api}</SectionTitle>
      <Txt token="label">{strings.data.apiExample}</Txt>
      <View style={[styles.code, { backgroundColor: palette.sunken }]}>
        <Txt selectable token="meta" style={styles.mono}>
          {`curl '${absoluteUrl('/v1/vehicles?bbox=4.80,50.44,4.92,50.49')}'`}
        </Txt>
      </View>
      <LinkButton label={strings.data.apiDocs} role="link" icon={ExternalLink} hint={strings.common.opensOutside} onPress={() => void openOutside(absoluteUrl('/v1/openapi.json'))} />
      <LinkButton label={strings.developers.entry} role="link" onPress={() => router.push('/developers')} />
      <SectionTitle>{strings.data.downloads}</SectionTitle>
      <Txt color="inkSecondary">{strings.data.unofficial}</Txt>
      <Pending resource={datasets} lines={3} />
      {datasets.data?.items.length === 0 ? <Notice text={strings.data.none} /> : null}
      {datasets.data?.items.map((dataset) => (
        <DatasetBlock key={dataset.id} dataset={dataset} />
      ))}
      <SectionTitle>{strings.data.source}</SectionTitle>
      <NetworkAttributions />
      <Meta>
        {strings.sources.modified}
      </Meta>
    </Screen>
  );
}

const styles = StyleSheet.create({
  dataset: { gap: space.x1, marginTop: space.x3 },
  code: { padding: space.x3, borderRadius: radius.control, marginTop: space.x1 },
  mono: { fontFamily: 'monospace', fontSize: 13 },
});
