import { FlashList } from '@shopify/flash-list';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api/endpoints';
import type { Alert } from '@/api/types';
import { follows, followedRouteIds } from '@/features/follows';
import { network } from '@/features/network';
import { strings } from '@/i18n';
import { normalizeText } from '@/lib/network';
import { useResource } from '@/lib/resource';
import { useStore } from '@/lib/store';
import { space } from '@/theme/tokens';
import { AlertRow } from '@/ui/AlertRow';
import { Field } from '@/ui/Field';
import { Divider } from '@/ui/Rows';
import { Screen } from '@/ui/Screen';
import { Segmented } from '@/ui/Segmented';
import { ErrorNotice, Notice, Skeleton } from '@/ui/States';
import { Txt } from '@/ui/Txt';

const PAGE = 200;
const MAX_PAGES = 15;

type Period = 'active' | 'upcoming';

/** The whole list, page after page: the filters need all of it. */
async function loadAll(state: Period, signal: AbortSignal): Promise<Alert[]> {
  const items: Alert[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const result = await api.alerts({ state, cursor, limit: PAGE }, signal);
    items.push(...result.items);
    if (!result.nextCursor) break;
    cursor = result.nextCursor;
  }
  return items;
}

const renderAlert = ({ item }: { item: Alert }) => <AlertRow alert={item} />;

export default function AlertsScreen() {
  const { scope: asked } = useLocalSearchParams<{ scope?: string }>();
  const items = useStore(follows, (state) => state.items);
  const followed = useMemo(() => followedRouteIds(items), [items]);
  const [scope, setScope] = useState<'mine' | 'all'>(asked === 'all' || followed.size === 0 ? 'all' : 'mine');
  const [period, setPeriod] = useState<Period>('active');
  const [filter, setFilter] = useState('');
  const [needle, setNeedle] = useState('');
  const routes = useStore(network, (state) => state.byId);
  const { data, error, refresh } = useResource(`alerts/${period}`, (signal) => loadAll(period, signal), { staleMs: 120_000 });

  useEffect(() => {
    const timer = setTimeout(() => setNeedle(normalizeText(filter)), 200);
    return () => clearTimeout(timer);
  }, [filter]);

  const shown = useMemo(() => {
    const base = scope === 'mine' ? data?.filter((alert) => alert.routeIds.some((id) => followed.has(id))) : data;
    if (!needle) return base;
    return base?.filter(
      (alert) => normalizeText(alert.header).includes(needle) || alert.routeIds.some((id) => normalizeText(routes.get(id)?.shortName ?? '') === needle),
    );
  }, [data, scope, followed, needle, routes]);

  return (
    <Screen scroll={false}>
      <View style={styles.filters}>
        <Segmented
          label={strings.alerts.title}
          value={scope}
          onChange={setScope}
          options={[
            { value: 'mine', label: strings.alerts.mine },
            { value: 'all', label: strings.alerts.all },
          ]}
        />
        <Segmented
          label={strings.rule.when}
          value={period}
          onChange={setPeriod}
          options={[
            { value: 'active', label: strings.alerts.active },
            { value: 'upcoming', label: strings.alerts.upcoming },
          ]}
        />
      </View>
      {scope === 'all' ? <Field label={strings.alerts.filter} value={filter} onChangeText={setFilter} autoCorrect={false} /> : null}
      {error && !data ? <ErrorNotice error={error} onRetry={refresh} /> : null}
      {!data && !error ? <Skeleton lines={6} /> : null}
      {shown ? (
        <Txt token="meta" color="inkSecondary">
          {strings.alerts.count(shown.length)}
        </Txt>
      ) : null}
      {shown?.length === 0 ? (
        <Notice text={scope === 'mine' ? (followed.size === 0 ? strings.alerts.noFollow : strings.alerts.empty) : strings.alerts.emptyAll} />
      ) : null}
      <View style={styles.list}>
        <FlashList
          data={shown ?? []}
          renderItem={renderAlert}
          keyExtractor={(alert) => alert.id}
          ItemSeparatorComponent={Divider}
          ListFooterComponent={
            shown?.length ? (
              <Txt token="meta" color="inkSecondary" style={styles.footer}>
                {strings.alerts.source}
              </Txt>
            ) : null
          }
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  filters: { gap: space.x2, marginBottom: space.x3 },
  list: { flex: 1 },
  footer: { paddingVertical: space.x4 },
});
