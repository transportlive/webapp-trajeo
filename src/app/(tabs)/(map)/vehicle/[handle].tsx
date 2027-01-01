import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useEffectEvent, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ApiError } from '@/api/client';
import { api } from '@/api';
import { useCarrier } from '@/features/carriers';
import { follows } from '@/features/follows';
import { openDetour } from '@/features/detours/DetourRow';
import { useTripDetours } from '@/features/detours/useDetours';
import { mapDriver } from '@/features/mapDriver';
import { collection, focusMap, lineFeature, stopFeature, useMapScene } from '@/features/mapScene';
import { useRoute } from '@/features/network';
import { PastLink } from '@/features/PastLink';
import { StopTimeline } from '@/features/StopTimeline';
import { strings } from '@/i18n';
import { placeName } from '@/i18n/names';
import { useServiceNow } from '@/lib/clock';
import { buildPath, decodePolyline, projectOnPath } from '@/lib/geo';
import { kindName, kindNoun, kindOfRoute, parseHandle } from '@/lib/network';
import { useResourceFor } from '@/api/resource';
import { useStore } from '@/lib/store';
import { formatAge, formatClock, formatVehicleDelay, formatSpeed, freshnessOf } from '@/lib/time';
import { getSignColors } from '@/theme/signColors';
import { space } from '@/theme/tokens';
import { useScheme } from '@/theme/useTheme';
import { Button, ButtonRow, LinkButton } from '@/ui/Button';
import { CrowdingBars, DelayText, FreshnessLabel } from '@/ui/Delay';
import { RouteTags } from '@/features/transit/RouteTags';
import { SheetPending } from '@/ui/SheetPending';
import { VehicleSign } from '@/features/transit/VehicleSign';
import { Pressy } from '@/ui/Pressy';
import { SectionTitle } from '@/ui/Rows';
import { PeekArea } from '@/ui/Sheet';
import { SheetHeader } from '@/ui/SheetHeader';
import { Notice } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

const FIRST_STOPS = 8;

export default function VehiclePage() {
  const { handle: param } = useLocalSearchParams<{ handle: string }>();
  const handle = parseHandle(param);
  const now = useServiceNow(5_000);
  const scheme = useScheme();
  const [allStops, setAllStops] = useState(false);
  const { data, error, refresh } = useResourceFor(handle, (known) => `vehicle/${known}`, api.vehicle, {
    staleMs: 5_000,
    pollMs: 15_000,
  });
  const route = useRoute(data?.routeId);
  const carrier = useCarrier(data?.carrierId ?? route?.carrierId);
  const followed = useStore(follows, (state) => state.items);
  const gone = handle === null || (error instanceof ApiError && error.status === 404);

  const shape = data?.shape;
  const points = useMemo(() => (shape ? decodePolyline(shape) : null), [shape]);
  const lat = data?.lat;
  const lon = data?.lon;
  const nextStops = data?.nextStops;
  const detours = useTripDetours([data?.tripId]);
  const routeId = data?.routeId ?? null;

  const scene = useMemo(() => {
    const color = getSignColors(route?.color, scheme).text;
    const lines = [];
    if (points && lat !== undefined && lon !== undefined) {
      const path = buildPath(points);
      const { along } = projectOnPath(path, lat, lon);
      const split = path.cumulative.findIndex((distance) => distance > along);
      const done = split < 1 ? [] : [...points.slice(0, split), [lon, lat] as [number, number]];
      const left = split < 1 ? points : [[lon, lat] as [number, number], ...points.slice(split)];
      if (done.length > 1) lines.push(lineFeature(done, { kind: 'route', color, opacity: 0.35 }));
      lines.push(lineFeature(left, { kind: 'route', color }));
    }
    return {
      selectedVehicle: handle,
      focusRouteId: routeId,
      lines: collection(lines),
      stops: nextStops
        ? collection(
            nextStops.map((stop) =>
              stopFeature({ id: stop.stopId, name: stop.name, lat: stop.lat, lon: stop.lon }, stop.skipped ? 'closed' : 'plain'),
            ),
          )
        : null,
    };
  }, [handle, routeId, route?.color, scheme, points, lat, lon, nextStops]);
  useMapScene(scene);

  useEffect(() => {
    if (routeId && points) mapDriver.setShapes(routeId, [points]);
  }, [routeId, points]);

  // A shared link may open a vehicle that is outside the current view.
  const located = lat !== undefined;
  const showOnce = useEffectEvent(() => {
    if (lat !== undefined && lon !== undefined && handle !== null && !mapDriver.positionOf(handle)) focusMap({ lat, lon, zoom: 14.5 });
  });
  useEffect(() => {
    if (located) showOnce();
  }, [handle, located]);

  if (gone && !data) {
    return (
      <PeekArea>
        <SheetHeader title={strings.vehicle.title} />
        <Notice text={strings.vehicle.gone} />
      </PeekArea>
    );
  }
  if (!data) return <SheetPending title={strings.vehicle.title} resource={{ error, refresh }} lines={2} />;

  const age = now - data.positionTime;
  const lost = freshnessOf(age) === 'lost' || gone;
  const headsign = placeName(data.headsign ?? route?.longName ?? '');
  const estimated = data.estimated ?? false;
  // Nobody measured the speed of an estimated position.
  const speed = !estimated && freshnessOf(age) === 'live' ? formatSpeed(data.speedKmh) : null;
  const missed = new Set(detours.flatMap((detour) => detour.passages?.flatMap((passage) => passage.missedStopIds) ?? []));
  // Behind the vehicle it no longer matters.
  const ahead = detours.find((detour) => detour.passages?.some(({ beforeStopId }) => data.nextStops.some((stop) => stop.stopId === beforeStopId)));
  const followedStops = new Set(followed.filter((item) => item.kind === 'stop').map((item) => item.id));
  const stops = (allStops ? data.nextStops : data.nextStops.slice(0, FIRST_STOPS)).map((stop) => ({
    key: stop.stopId,
    name: placeName(stop.name),
    scheduled: stop.scheduled,
    expected: lost ? null : stop.expected,
    skipped: stop.skipped,
    marked: followedStops.has(stop.stopId),
    note: [missed.has(stop.stopId) && strings.detour.missed, followedStops.has(stop.stopId) && strings.vehicle.followedStop].filter(Boolean).join(' · '),
  }));
  const line = route?.shortName ?? '?';
  const kind = data.kind ?? (route ? kindOfRoute(route) : null);
  const noun = kind ? kindNoun(kind) : strings.anyVehicle.toLowerCase();
  // A server refuses what the carrier does not allow: do not offer it.
  const canReport = !gone && (carrier ? carrier.capabilities.crowding : !estimated);
  const canSetBody = kind === 'bus' && !estimated && (carrier?.capabilities.body ?? true);
  const body = data.body?.value ?? 'unknown';
  const { level, reports, updatedAt, mixed, fullToConfirm } = data.crowding;

  return (
    <View>
      <PeekArea>
        <SheetHeader
          title={strings.vehicle.towards(headsign)}
          pageTitle={[route && strings.common.line(route.shortName), strings.vehicle.towards(headsign)].filter(Boolean).join(', ')}
          lead={
            <Pressy
              accessibilityLabel={strings.vehicle.openLine(line)}
              onPress={() => routeId && router.push({ pathname: '/line/[routeId]', params: { routeId } })}
            >
              <VehicleSign large height={48} route={route} />
            </Pressy>
          }
        >
          <View
            accessible
            accessibilityLabel={strings.vehicle.spoken(kind ? kindName(kind) : strings.anyVehicle, line, headsign, formatVehicleDelay(data.delay), estimated ? strings.vehicle.estimatedAge : formatAge(age))}
          >
            <DelayText delay={data.delay} vehicle />
            {estimated ? null : (
              <View style={styles.inline}>
                <FreshnessLabel positionTime={data.positionTime} now={now} />
                {speed ? <Txt token="meta">· {speed}</Txt> : null}
              </View>
            )}
          </View>
          {kind ? <RouteTags route={{ carrierId: carrier?.id, kind, type: route?.type ?? 3, area: route?.area }} /> : null}
          {estimated ? <Txt token="meta">{strings.vehicle.estimated}</Txt> : null}
        </SheetHeader>
        <ButtonRow>
          <Button
            label={strings.vehicle.seeLine}
            onPress={() => routeId && router.push({ pathname: '/line/[routeId]', params: { routeId } })}
            disabled={!routeId}
          />
          {canReport ? (
            <Button
              label={strings.vehicle.report}
              kind="primary"
              onPress={() => router.push({ pathname: '/report/[handle]', params: { handle: String(handle), line, noun } })}
            />
          ) : null}
        </ButtonRow>
      </PeekArea>
      {gone ? <Notice text={strings.vehicle.gone} /> : lost ? <Notice text={(estimated ? strings.vehicle.estimatedLost : strings.vehicle.lost)(noun, formatClock(data.positionTime))} tone="late" /> : null}

      {ahead && !gone ? <Notice text={strings.detour.onTheWay} tone="detour" action={strings.detour.see} onAction={() => openDetour(ahead.id)} /> : null}

      {canReport || (level > 0 && updatedAt) ? <SectionTitle>{strings.vehicle.crowding}</SectionTitle> : null}
      {level === 0 || !updatedAt ? (
        canReport ? <Txt>{strings.crowding.none}</Txt> : null
      ) : (
        <View accessible style={styles.crowding}>
          <CrowdingBars level={level} />
          <View style={styles.grow}>
            {mixed ? <Txt token="meta">{strings.crowding.mixed}</Txt> : null}
            <Txt token="bodyStrong">{fullToConfirm ? strings.crowding.fullToConfirm : strings.crowding.levels[level]}</Txt>
            <Meta>
              {strings.crowding.source(reports, formatAge(now - updatedAt))}
            </Meta>
            {fullToConfirm ? <Txt token="meta">{strings.crowding.askConfirm}</Txt> : null}
          </View>
        </View>
      )}

      {canSetBody ? (
        <>
          <SectionTitle>{strings.body.title}</SectionTitle>
          <Txt token={body === 'unknown' ? 'body' : 'bodyStrong'}>
            {strings.body.names[body]}
          </Txt>
          <Meta>
            {body === 'unknown' ? strings.body.why : strings.body.source(data.body?.reports ?? 0)}
          </Meta>
          {/* An older server does not know this report. */}
          {data.body && !gone ? (
            <LinkButton
              label={body === 'unknown' ? strings.body.report : strings.body.correct}
              onPress={() => router.push({ pathname: '/body/[handle]', params: { handle: String(handle) } })}
            />
          ) : null}
        </>
      ) : null}

      <SectionTitle>{strings.vehicle.nextStops}</SectionTitle>
      {stops.length === 0 ? (
        <Txt color="inkSecondary">{strings.vehicle.noStops}</Txt>
      ) : (
        <StopTimeline stops={stops} now={now} onPress={(stopId) => router.push({ pathname: '/stop/[stopId]', params: { stopId } })} />
      )}
      {!allStops && data.nextStops.length > FIRST_STOPS ? (
        <LinkButton label={strings.vehicle.showAllStops(data.nextStops.length)} onPress={() => setAllStops(true)} />
      ) : null}
      {routeId ? <PastLink label={strings.vehicle.past} routeId={routeId} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  inline: { flexDirection: 'row', flexWrap: 'wrap', gap: space.x1 },
  crowding: { flexDirection: 'row', alignItems: 'center', gap: space.x3 },
  grow: { flex: 1 },
});
