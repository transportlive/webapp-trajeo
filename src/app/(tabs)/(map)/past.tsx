import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api';
import { carrierNames, useCarriers } from '@/features/carriers';
import { mapBounds, serverConfig } from '@/features/config';
import { useFilm } from '@/features/film';
import { NoFilm } from '@/features/NoFilm';
import { viewBbox } from '@/features/mapDriver';
import { EMPTY_SCENE, collection, focusMap, lineFeature, useMapScene } from '@/features/mapScene';
import { useRoute } from '@/features/network';
import { pastPlayer, pastState } from '@/features/past';
import { preferences } from '@/features/preferences';
import { PlayerControls, SpeedChoice, stepPlayer } from '@/features/PlayerControls';
import { strings } from '@/i18n';
import { bboxOf, courseOf } from '@/lib/geo';
import { useResource } from '@/lib/resource';
import { useStore } from '@/lib/store';
import { getSignColors } from '@/theme/signColors';
import { space } from '@/theme/tokens';
import { useScheme } from '@/theme/useTheme';
import { Button, ButtonRow } from '@/ui/Button';
import { PeekArea } from '@/ui/Sheet';
import { ErrorNotice, Notice } from '@/ui/States';
import { Meta } from '@/ui/Txt';

const DAY = 86_400;

export default function PastPage() {
  const film = useFilm();
  // The player asks for positions as soon as it opens.
  return film === null || film === 'none' ? <NoFilm title={strings.past.title} pending={film === null} /> : <Player />;
}

function Player() {
  const { route: routeId, at: atParam } = useLocalSearchParams<{ route?: string; at?: string }>();
  const scheme = useScheme();
  const route = useRoute(routeId);
  const { range, at, error } = useStore(pastState, (state) => state);
  const carriers = useCarriers();
  const recorded = carriers.filter((carrier) => carrier.capabilities.positions === 'measured').map(({ id }) => id);
  const history = useStore(serverConfig, (state) => state.config?.history ?? null);
  const detail = useResource(routeId ? `route/${routeId}` : null, (signal) => api.route(routeId!, signal), { staleMs: 300_000 });

  const scene = useMemo(() => {
    const color = getSignColors(route?.color, scheme).text;
    return {
      ...EMPTY_SCENE,
      onlyRouteId: routeId ?? null,
      lines: collection((detail.data?.directions ?? []).map((item) => lineFeature(courseOf(item), { kind: 'route', color }))),
      stops: collection([]),
    };
  }, [routeId, route?.color, scheme, detail.data]);
  useMapScene(scene);

  const directions = detail.data?.directions;
  useEffect(() => {
    const box = bboxOf((directions ?? []).flatMap(courseOf).map(([lon, lat]) => ({ lat, lon })));
    if (!box) return;
    const timer = setTimeout(() => focusMap({ bbox: box }), 60);
    return () => clearTimeout(timer);
  }, [directions]);

  const open = () => {
    const wanted = atParam ? Date.parse(atParam) / 1000 : NaN;
    // A line is followed over its whole length, wherever the map looks.
    const area = routeId ? null : viewBbox() ?? mapBounds();
    void pastPlayer.open(area, routeId ?? null, Number.isFinite(wanted) ? wanted : null);
  };
  useEffect(() => {
    open();
    return () => pastPlayer.close();
    // Opened once per line; the time then belongs to the player.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeId]);

  // Moving the map outside the loaded area loads the new one.
  const view = useStore(preferences, (state) => state.lastView);
  const hasRange = range !== null;
  useEffect(() => {
    if (routeId || !hasRange) return;
    const timer = setTimeout(() => {
      const bbox = viewBbox();
      if (bbox) pastPlayer.setArea(bbox);
    }, 500);
    return () => clearTimeout(timer);
  }, [view, routeId, hasRange]);

  if (error && !range) {
    return (
      <PeekArea>
        <ErrorNotice error={error} onRetry={open} />
        <Button label={strings.past.back} onPress={() => router.dismissTo('/')} />
      </PeekArea>
    );
  }
  if (range && range.to <= range.from) {
    return (
      <PeekArea>
        <Notice text={strings.past.unavailable} />
        <Button label={strings.past.back} onPress={() => router.dismissTo('/')} />
      </PeekArea>
    );
  }

  // The slider covers at most one day, inside what was recorded.
  const dayStart = range && at !== null ? at - ((at - range.from) % DAY) : 0;
  const dayEnd = range ? Math.min(range.to, dayStart + DAY) : 0;
  const manyDays = range !== null && range.to - range.from > DAY;

  return (
    <View>
      <PeekArea>
        <PlayerControls min={dayStart} max={dayEnd} context={route ? strings.past.filtered(route.shortName) : null} />
      </PeekArea>
      <SpeedChoice />
      {manyDays ? (
        <View style={styles.block}>
          <ButtonRow>
            <Button label={strings.past.previousDay} disabled={at === null || at - DAY < range.from} onPress={() => stepPlayer(-DAY)} />
            <Button label={strings.past.nextDay} disabled={at === null || at + DAY > range.to} onPress={() => stepPlayer(DAY)} />
          </ButtonRow>
        </View>
      ) : null}
      <View style={styles.block}>
        <Button label={strings.past.back} onPress={() => router.dismissTo('/')} />
      </View>
      {history ? (
        <Meta style={styles.block}>
          {[
            strings.past.smoothed(history.stepSeconds),
            strings.past.limits(history.retentionDays),
            recorded.length && recorded.length < carriers.length ? strings.carriers.recordedOnly(carrierNames(recorded)) : null,
            history.delayMinutes ? strings.past.delayed(history.delayMinutes) : null,
          ]
            .filter(Boolean)
            .join(' ')}
        </Meta>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { marginTop: space.x4 },
});
