import { useLocalSearchParams } from 'expo-router';
import { ExternalLink } from '@/ui/icons';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api';
import { findAlert } from '@/features/alerts';
import { openLine, openOutside, openStop } from '@/features/navigation';
import { usePageTitle } from '@/lib/pageTitle';
import { useCarrier } from '@/features/carriers';
import { StopRow } from '@/features/stops/StopRow';
import { network } from '@/features/network';
import { strings } from '@/i18n';
import { language } from '@/i18n/language';
import { useResource } from '@/api/resource';
import { useStore } from '@/lib/store';
import { space } from '@/theme/tokens';
import { alertPeriod } from '@/features/transit/AlertRow';
import { CarrierBadge } from '@/features/transit/CarrierBadge';
import { LinkButton } from '@/ui/Button';
import { Divided, SectionTitle } from '@/ui/Rows';
import { RouteRow } from '@/features/transit/RouteRow';
import { Screen } from '@/ui/Screen';
import { ErrorNotice, Notice, Skeleton } from '@/ui/States';
import { Meta, spokenIn, Txt } from '@/ui/Txt';

const MAX_STOPS = 20;

function AlertStop({ stopId }: { stopId: string }) {
  const { data } = useResource(`stop/${stopId}`, (signal) => api.stop(stopId, signal), { staleMs: 3_600_000 });
  if (!data) return null;
  return <StopRow stop={data.stop} onPress={() => openStop(stopId)} />;
}

export default function AlertScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, refresh, updatedAt } = useResource(`alert/${id}`, (signal) => findAlert(id, signal), { staleMs: 120_000 });
  const byId = useStore(network, (state) => state.byId);
  const carrier = useCarrier(data?.carrierId);
  usePageTitle(data?.header);
  const routes = useMemo(() => data?.routeIds.flatMap((routeId) => byId.get(routeId) ?? []) ?? [], [data, byId]);

  if (!data) {
    return (
      <Screen>
        {error ? <ErrorNotice error={error} onRetry={refresh} /> : updatedAt ? <Notice text={strings.alerts.gone} /> : <Skeleton />}
      </Screen>
    );
  }
  const otherLanguage = data.language && data.language !== language() ? strings.alerts.otherLanguage[data.language] : null;
  return (
    <Screen>
      <View style={styles.badge}>
        <CarrierBadge carrierId={carrier?.id} large />
      </View>
      <Txt token="title" heading {...spokenIn(data.language)}>
        {data.header}
      </Txt>
      <Txt token="bodyStrong" style={styles.block}>
        {alertPeriod(data)}
      </Txt>
      {/* The official wording is shown as it is. */}
      <Txt selectable style={styles.block} {...spokenIn(data.language)}>
        {data.description}
      </Txt>
      {otherLanguage ? <Meta style={styles.block}>{otherLanguage}</Meta> : null}
      <Meta style={styles.block}>
        {strings.alerts.source(carrier?.name ?? '')}
      </Meta>
      {data.url ? (
        <LinkButton label={strings.alerts.openSource(carrier?.shortName)} role="link" hint={strings.common.opensOutside} icon={ExternalLink} onPress={() => void openOutside(data.url!)} />
      ) : null}
      {routes.length ? <SectionTitle>{strings.alerts.lines}</SectionTitle> : null}
      {routes.map((route) => (
        <Divided key={route.id}>
          <RouteRow route={route} onPress={(item) => openLine(item.id)} />
        </Divided>
      ))}
      {data.stopIds.length ? <SectionTitle>{strings.alerts.stops}</SectionTitle> : null}
      {data.stopIds.slice(0, MAX_STOPS).map((stopId) => (
        <AlertStop key={stopId} stopId={stopId} />
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({ badge: { flexDirection: 'row', marginBottom: space.x2 }, block: { marginTop: space.x3 } });
