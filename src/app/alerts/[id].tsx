import { useLocalSearchParams } from 'expo-router';
import { ExternalLink } from '@/ui/icons';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api/endpoints';
import type { Alert } from '@/api/types';
import { openLine, openOutside, openStop } from '@/features/navigation';
import { network } from '@/features/network';
import { strings } from '@/i18n';
import { formatStopName } from '@/lib/network';
import { useResource } from '@/lib/resource';
import { useStore } from '@/lib/store';
import { space } from '@/theme/tokens';
import { alertPeriod } from '@/ui/AlertRow';
import { LinkButton } from '@/ui/Button';
import { Divider, ListRow, RouteRow, SectionTitle } from '@/ui/Rows';
import { Screen } from '@/ui/Screen';
import { ErrorNotice, Notice, Skeleton } from '@/ui/States';
import { Txt } from '@/ui/Txt';

const MAX_STOPS = 20;

/** There is no endpoint for one alert: look through the pages until it shows up. */
async function findAlert(id: string, signal: AbortSignal): Promise<Alert | null> {
  let cursor: string | undefined;
  for (let page = 0; page < 15; page++) {
    const result = await api.alerts({ state: 'all', cursor, limit: 200 }, signal);
    const found = result.items.find((alert) => alert.id === id);
    if (found) return found;
    if (!result.nextCursor) return null;
    cursor = result.nextCursor;
  }
  return null;
}

function AlertStop({ stopId }: { stopId: string }) {
  const { data } = useResource(`stop/${stopId}`, (signal) => api.stop(stopId, signal), { staleMs: 3_600_000 });
  if (!data) return null;
  const { stop, locality } = formatStopName(data.stop.name);
  return <ListRow title={stop} detail={locality} onPress={() => openStop(stopId)} />;
}

export default function AlertScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, refresh, updatedAt } = useResource(`alert/${id}`, (signal) => findAlert(id, signal), { staleMs: 120_000 });
  const byId = useStore(network, (state) => state.byId);
  const routes = useMemo(() => data?.routeIds.flatMap((routeId) => byId.get(routeId) ?? []) ?? [], [data, byId]);

  if (!data) {
    return (
      <Screen>
        {error ? <ErrorNotice error={error} onRetry={refresh} /> : updatedAt ? <Notice text={strings.alerts.gone} /> : <Skeleton />}
      </Screen>
    );
  }
  return (
    <Screen>
      <Txt token="title" heading>
        {data.header}
      </Txt>
      <Txt token="bodyStrong" style={styles.block}>
        {alertPeriod(data)}
      </Txt>
      {/* The official wording is shown as it is. */}
      <Txt selectable style={styles.block}>
        {data.description}
      </Txt>
      <Txt token="meta" color="inkSecondary" style={styles.block}>
        {strings.alerts.source}
      </Txt>
      {data.url ? (
        <LinkButton label={strings.alerts.openSource} role="link" hint={strings.common.opensOutside} icon={ExternalLink} onPress={() => void openOutside(data.url!)} />
      ) : null}
      {routes.length ? <SectionTitle>{strings.alerts.lines}</SectionTitle> : null}
      {routes.map((route) => (
        <View key={route.id}>
          <RouteRow route={route} onPress={(item) => openLine(item.id)} />
          <Divider />
        </View>
      ))}
      {data.stopIds.length ? <SectionTitle>{strings.alerts.stops}</SectionTitle> : null}
      {data.stopIds.slice(0, MAX_STOPS).map((stopId) => (
        <AlertStop key={stopId} stopId={stopId} />
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({ block: { marginTop: space.x3 } });
