import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useCarrier } from '@/features/carriers';
import { openOnMap } from '@/features/navigation';
import { LineSign } from '@/features/transit/LineSign';
import { strings } from '@/i18n';
import { placeName } from '@/i18n/names';
import { useServiceNow } from '@/lib/clock';
import type { AnnouncedDetour, Detour } from '@/models/detour';
import type { Route } from '@/models/route';
import { size, space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { Check, SignpostBig } from '@/ui/icons';
import { Pressy } from '@/ui/Pressy';
import { Divided } from '@/ui/Rows';
import { Meta, Txt } from '@/ui/Txt';
import { detourRouteIds, detourSummary, detourTitle, routesOf, useLines } from './texts';

const MAX_SIGNS = 5;
const MAX_STOPS = 3;

export const openDetour = (id: string) => openOnMap({ pathname: '/detour/[id]', params: { id } });

export function LineSigns({ routes }: { routes: Route[] }) {
  return (
    <View style={styles.signs}>
      {routes.slice(0, MAX_SIGNS).map((route) => (
        <LineSign key={route.id} route={route} />
      ))}
      {routes.length > MAX_SIGNS ? <Txt token="label">{strings.alerts.moreLines(routes.length - MAX_SIGNS)}</Txt> : null}
    </View>
  );
}

function Row({ title, detail, isOver, routes, note, onPress }: {
  title: string;
  detail: string;
  isOver?: boolean;
  /** Left out on the page of a line. */
  routes?: Route[];
  note?: string | null;
  onPress: () => void;
}) {
  const palette = usePalette();
  const Icon = isOver ? Check : SignpostBig;
  const lines = routes?.length ? strings.detour.line(routes.map((route) => route.shortName)) : null;
  return (
    <Divided>
      <Pressy onPress={onPress} accessibilityLabel={[title, lines, detail, note].filter(Boolean).join('. ')} style={styles.row}>
        <Icon size={size.icon} strokeWidth={1.75} color={isOver ? palette.ok : palette.detour} style={styles.icon} />
        <View style={styles.text}>
          <Txt token="bodyStrong">{title}</Txt>
          <Meta>{detail}</Meta>
          {note ? <Meta>{note}</Meta> : null}
          {routes?.length ? <LineSigns routes={routes} /> : null}
        </View>
      </Pressy>
    </Divided>
  );
}

export function DetourRow({ detour, showLines = true }: { detour: Detour; showLines?: boolean }) {
  const now = useServiceNow();
  const byId = useLines();
  return (
    <Row
      title={detourTitle(detour.state)}
      detail={detourSummary(detour, now, byId)}
      isOver={detour.state === 'over'}
      routes={showLines ? routesOf(detourRouteIds(detour), byId) : undefined}
      note={detour.demo ? strings.detour.demo : null}
      onPress={() => openDetour(detour.id)}
    />
  );
}

const namesOf = (item: AnnouncedDetour) => [...new Set(item.stops.map((stop) => placeName(stop.name)))];
const wordsOf = ({ notice }: AnnouncedDetour) => notice.description || notice.header;

/** An operator writes one notice for each stop, often in the same words: those that would read the same are one. */
export function mergeNotices(items: AnnouncedDetour[]): AnnouncedDetour[] {
  const merged = new Map<string, AnnouncedDetour>();
  for (const item of items) {
    const key = JSON.stringify([item.notice.carrierId, wordsOf(item), namesOf(item)]);
    const known = merged.get(key);
    merged.set(key, known ? { ...known, routeIds: [...new Set([...known.routeIds, ...item.routeIds])] } : item);
  }
  return [...merged.values()];
}

export function AnnouncedRow({ item, showLines = true }: { item: AnnouncedDetour; showLines?: boolean }) {
  const byId = useLines();
  const { carrierId } = item.notice;
  const carrier = useCarrier(carrierId)?.shortName ?? carrierId;
  const stops = namesOf(item);
  return (
    <Row
      title={strings.detour.announcedBy(carrier)}
      detail={wordsOf(item)}
      note={stops.length ? strings.detour.atStops(stops.slice(0, MAX_STOPS), Math.max(0, stops.length - MAX_STOPS)) : null}
      routes={showLines ? routesOf(item.routeIds, byId) : undefined}
      onPress={() => router.push({ pathname: '/alerts/[id]', params: { id: item.notice.alertId } })}
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.x3, paddingVertical: space.x3, minHeight: size.row },
  icon: { marginTop: 1 },
  text: { flex: 1, gap: space.x1 },
  signs: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.x2, rowGap: space.x1, marginTop: space.x1 },
});
