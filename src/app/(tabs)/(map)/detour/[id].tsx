import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { ApiError } from '@/api/client';
import { useCarrier } from '@/features/carriers';
import { detourRouteIds, detourSummary, detourTitle, formatMoment, routesOf, useLines } from '@/features/detours/texts';
import { LineSigns } from '@/features/detours/DetourRow';
import { useDetour } from '@/features/detours/useDetours';
import { focusMap, useMapScene } from '@/features/mapScene';
import { LineSign } from '@/features/transit/LineSign';
import { strings } from '@/i18n';
import { placeName } from '@/i18n/names';
import { useServiceNow } from '@/lib/clock';
import type { Detour, DetourStop } from '@/models/detour';
import { space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { Divided, ListRow, SectionTitle } from '@/ui/Rows';
import { PeekArea } from '@/ui/Sheet';
import { SheetHeader } from '@/ui/SheetHeader';
import { SheetPending } from '@/ui/SheetPending';
import { Notice } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

/** The two strokes of the map, named: a drawing alone does not explain itself. */
function Legend() {
  const palette = usePalette();
  return (
    <View style={styles.legend}>
      <View accessible style={styles.key}>
        <View aria-hidden style={[styles.stroke, { borderColor: palette.detour, borderStyle: 'dashed' }]} />
        <Meta>{strings.detour.legend.path}</Meta>
      </View>
      <View accessible style={styles.key}>
        <View aria-hidden style={[styles.stroke, { borderColor: palette.lineControl, borderStyle: 'solid' }]}>
          <Txt token="label" color="inkSecondary" style={styles.crosses}>
            × ×
          </Txt>
        </View>
        <Meta>{strings.detour.legend.skipped}</Meta>
      </View>
    </View>
  );
}

/** The two sides of a street are one stop for the reader. */
function stopsByName(stops: DetourStop[]): DetourStop[] {
  const found = new Map<string, DetourStop>();
  for (const stop of stops) {
    const known = found.get(stop.name);
    found.set(stop.name, known ? { ...known, routeIds: [...known.routeIds, ...stop.routeIds] } : stop);
  }
  return [...found.values()];
}

function sentenceOf(detour: Detour, now: number): string {
  if (detour.state === 'over') return strings.detour.overText;
  if (detour.state === 'ending') return strings.detour.endingText;
  if (detour.state === 'unknown') return strings.detour.unknownText(formatMoment(detour.lastSeen, now));
  return strings.detour.certainty[detour.confidence];
}

/** Whether the operator says it too, in its own words. */
function Source({ detour }: { detour: Detour }) {
  const notice = detour.notices[0];
  const known = useCarrier(notice?.carrierId);
  if (!notice) return <Txt>{strings.detour.source}</Txt>;
  const carrier = known?.shortName ?? notice.carrierId;
  return (
    <>
      <Txt>{(notice.samePlace ? strings.detour.sourceConfirmed : strings.detour.maybeRelated)(carrier)}</Txt>
      <Divided>
        <ListRow title={notice.header} detail={notice.description} onPress={() => router.push({ pathname: '/alerts/[id]', params: { id: notice.alertId } })} />
      </Divided>
    </>
  );
}

export default function DetourPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const now = useServiceNow();
  const byId = useLines();
  const detail = useDetour(id);
  const detour = detail.data;
  const gone = detail.error instanceof ApiError && detail.error.status === 404;

  useMapScene(useMemo(() => ({ detourId: id }), [id]));
  const framed = useRef<string | null>(null);
  const bounds = detour?.bounds;
  useEffect(() => {
    if (!bounds || framed.current === id) return;
    framed.current = id;
    // After the sheet took its place, so that the padding is right.
    const timer = setTimeout(() => focusMap({ bbox: bounds }), 60);
    return () => clearTimeout(timer);
  }, [id, bounds]);

  if (gone) {
    return (
      <PeekArea>
        <SheetHeader title={strings.detour.title} />
        <Notice text={strings.detour.gone} />
      </PeekArea>
    );
  }
  if (!detour) return <SheetPending title={strings.detour.title} resource={detail} />;

  const isOver = detour.state === 'over';
  const routeIds = detourRouteIds(detour);
  const routes = routesOf(routeIds, byId);
  return (
    <View>
      <PeekArea>
        <SheetHeader title={detourTitle(detour.state)}>
          <Txt token="bodyStrong">{detourSummary(detour, now, byId)}</Txt>
          <Txt token="meta">{sentenceOf(detour, now)}</Txt>
        </SheetHeader>
        <LineSigns routes={routes} />
      </PeekArea>
      {detour.demo ? <Notice text={strings.detour.demo} tone="late" /> : null}
      {isOver ? null : <Legend />}

      {isOver ? null : (
        <>
          <SectionTitle>{detour.state === 'active' ? strings.detour.stops : strings.detour.stopsMeanwhile}</SectionTitle>
          {detour.stops.length === 0 ? <Txt>{strings.detour.noStops}</Txt> : null}
          {stopsByName(detour.stops).map((stop) => (
            <Divided key={stop.id}>
              <ListRow
                title={placeName(stop.name)}
                detail={strings.detour.passing(routesOf(stop.routeIds, byId).map((route) => route.shortName))}
                onPress={() => router.push({ pathname: '/stop/[stopId]', params: { stopId: stop.id } })}
              />
            </Divided>
          ))}
        </>
      )}

      <SectionTitle>{strings.detour.lines}</SectionTitle>
      {routes.map((route) => (
        <Divided key={route.id}>
          <ListRow
            lead={<LineSign route={route} />}
            title={placeName(route.longName)}
            detail={[...new Set(detour.ways.flatMap((way) => way.lines.filter((line) => line.routeId === route.id).map((line) => strings.vehicle.towards(placeName(line.headsign)))))].join(' · ')}
            label={`${strings.common.line(route.shortName)}, ${placeName(route.longName)}`}
            onPress={() => router.push({ pathname: '/line/[routeId]', params: { routeId: route.id } })}
          />
        </Divided>
      ))}

      <View style={styles.source}>
        <Source detour={detour} />
        {isOver ? null : <Meta>{strings.detour.drawing}</Meta>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.x5, rowGap: space.x1, marginTop: space.x3 },
  key: { flexDirection: 'row', alignItems: 'center', gap: space.x2 },
  stroke: { width: 34, borderTopWidth: 4, height: 4, alignItems: 'center' },
  crosses: { position: 'absolute', top: -13 },
  source: { marginTop: space.x4, gap: space.x2 },
});
