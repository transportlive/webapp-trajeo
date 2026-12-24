import { ExternalLink } from '@/ui/icons';
import { StyleSheet, View } from 'react-native';
import { absoluteUrl } from '@/api/client';
import { api } from '@/api/endpoints';
import type { Dataset } from '@/api/types';
import { serverConfig } from '@/features/config';
import { openOutside } from '@/features/navigation';
import { strings } from '@/i18n';
import { useResource } from '@/lib/resource';
import { useStore } from '@/lib/store';
import { formatDate, formatMonth } from '@/lib/time';
import { radius, space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { LinkButton } from '@/ui/Button';
import { Divider, SectionTitle } from '@/ui/Rows';
import { Screen } from '@/ui/Screen';
import { ErrorNotice, Notice, Skeleton } from '@/ui/States';
import { Txt } from '@/ui/Txt';

const formatBytes = (bytes: number) =>
  bytes < 1_000_000
    ? `${Math.max(1, Math.round(bytes / 1000)).toLocaleString('fr-BE')} ko`
    : `${(bytes / 1_000_000).toLocaleString('fr-BE', { maximumFractionDigits: 1 })} Mo`;

/** The app has its own text for the kinds it knows. */
function describeDataset({ id, kind, period, title, method, attribution }: Dataset) {
  const known = kind === 'punctuality' || id.startsWith('punctuality') ? /\d{4}-\d{2}/.exec(period) : null;
  return {
    title: known ? strings.data.punctuality.title(formatMonth(known[0])) : title,
    method: known ? strings.data.punctuality.method : method,
    attribution: attribution.replace(/^Source: /, 'Source : '),
  };
}

function DatasetBlock({ dataset }: { dataset: Dataset }) {
  const text = describeDataset(dataset);
  return (
    <View style={styles.dataset}>
      <Txt token="bodyStrong">{text.title}</Txt>
      <Txt token="meta" color="inkSecondary">
        {`${strings.data.period} : ${dataset.period} · ${dataset.format} · ${formatBytes(dataset.bytes)}`}
      </Txt>
      <Txt token="meta" color="inkSecondary">
        {`${strings.data.updated} : ${formatDate(dataset.updatedAt)} · ${strings.data.license} : ${dataset.license}`}
      </Txt>
      <Txt token="meta">{`${strings.data.method} : ${text.method}`}</Txt>
      <Txt token="meta" color="inkSecondary">
        {text.attribution}
      </Txt>
      <LinkButton label={strings.data.download} role="link" icon={ExternalLink} hint={strings.common.opensOutside} onPress={() => void openOutside(absoluteUrl(dataset.url))} />
      <Divider />
    </View>
  );
}

export default function OpenDataScreen() {
  const palette = usePalette();
  const datasets = useResource('open/datasets', api.datasets, { staleMs: 300_000 });
  const attribution = useStore(serverConfig, (state) => state.config?.attribution);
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
      <SectionTitle>{strings.data.downloads}</SectionTitle>
      <Txt color="inkSecondary">{strings.data.unofficial}</Txt>
      {datasets.error && !datasets.data ? <ErrorNotice error={datasets.error} onRetry={datasets.refresh} /> : null}
      {!datasets.data && !datasets.error ? <Skeleton lines={3} /> : null}
      {datasets.data?.items.length === 0 ? <Notice text={strings.data.none} /> : null}
      {datasets.data?.items.map((dataset) => (
        <DatasetBlock key={dataset.id} dataset={dataset} />
      ))}
      <SectionTitle>{strings.data.source}</SectionTitle>
      <Txt>{attribution?.text ?? strings.sources.feedFallback}</Txt>
      <Txt token="meta" color="inkSecondary">
        {strings.sources.modified}
      </Txt>
    </Screen>
  );
}

const styles = StyleSheet.create({
  dataset: { gap: space.x1, marginTop: space.x3 },
  code: { padding: space.x3, borderRadius: radius.control, marginTop: space.x1 },
  mono: { fontFamily: 'monospace', fontSize: 13 },
});
