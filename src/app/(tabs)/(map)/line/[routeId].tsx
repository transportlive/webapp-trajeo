import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api';
import type { Vehicle } from '@/models/vehicle';
import { useCarrier } from '@/features/carriers';
import { serverConfig } from '@/features/config';
import { DetourRow } from '@/features/detours/DetourRow';
import { isActive, useLineDetours } from '@/features/detours/useDetours';
import { mapDriver } from '@/features/mapDriver';
import { collection, focusMap, lineFeature, stopFeature, useMapScene } from '@/features/mapScene';
import { useRoute, useSharedNumber } from '@/features/network';
import { PastLink } from '@/features/PastLink';
import { StopTimeline } from '@/features/StopTimeline';
import type { TimelineStop } from '@/features/StopTimeline';
import { strings } from '@/i18n';
import { placeName } from '@/i18n/names';
import type { ShapePath } from '@/lib/geo';
import { bboxOf, buildPath, courseOf, decodePolyline, projectOnPath } from '@/lib/geo';
import { useResource } from '@/api/resource';
import { useStore } from '@/lib/store';
import { delayState, formatVehicleDelay } from '@/lib/time';
import { getSignColors } from '@/theme/signColors';
import { space } from '@/theme/tokens';
import { useScheme } from '@/theme/useTheme';
import { AlertList } from '@/features/transit/AlertRow';
import { Button, ButtonRow, LinkButton } from '@/ui/Button';
import { FollowButton } from '@/features/transit/FollowButton';
import { RouteTags } from '@/features/transit/RouteTags';
import { SheetPending } from '@/ui/SheetPending';
import { VehicleSign } from '@/features/transit/VehicleSign';
import { SectionTitle } from '@/ui/Rows';
import { Segmented } from '@/ui/Segmented';
import { PeekArea } from '@/ui/Sheet';
import { SheetHeader } from '@/ui/SheetHeader';
import { ErrorNotice, Skeleton } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

/** Index of the stop each vehicle is at or heading to. */
function vehiclesByStop(vehicles: Vehicle[], path: ShapePath, stopAlongs: number[]): Map<number, Vehicle[]> {
  const result = new Map<number, Vehicle[]>();
  for (const vehicle of vehicles) {
    const { along } = projectOnPath(path, vehicle.lat, vehicle.lon);
    const next = stopAlongs.findIndex((distance) => distance >= along - 30);
    const index = next === -1 ? stopAlongs.length - 1 : next;
    result.set(index, [...(result.get(index) ?? []), vehicle]);
  }
  return result;
}

export default function LinePage() {
  const { routeId } = useLocalSearchParams<{ routeId: string }>();
  const scheme = useScheme();
  const [direction, setDirection] = useState(0);
  const cached = useRoute(routeId);
  const detail = useResource(`route/${routeId}`, (signal) => api.route(routeId, signal), { staleMs: 300_000 });
  const live = useResource(`route-vehicles/${routeId}`, (signal) => api.vehicles(null, [routeId], signal), {
    staleMs: 10_000,
    pollMs: 15_000,
  });
  const photosEnabled = useStore(serverConfig, (state) => state.config?.photosEnabled ?? false);
  const sameNumber = useSharedNumber(cached);
  const carrier = useCarrier(cached?.carrierId);
  const route = detail.data?.route ?? cached;
  const directions = detail.data?.directions;
  const current = directions?.[Math.min(direction, directions.length - 1)];

  const shapes = useMemo(() => directions?.map(courseOf) ?? [], [directions]);
  // Vehicles glide along a published shape only, not along the straight lines that stand for it.
  useEffect(() => {
    const published = directions?.flatMap((item) => (item.shape ? [decodePolyline(item.shape)] : [])) ?? [];
    if (published.length) mapDriver.setShapes(routeId, published);
  }, [routeId, directions]);

  const shape = shapes[Math.min(direction, shapes.length - 1)];
  const scene = useMemo(() => {
    const color = getSignColors(route?.color, scheme).text;
    const last = (current?.stops.length ?? 0) - 1;
    return {
      selectedVehicle: null,
      focusRouteId: routeId,
      onlyRouteId: routeId,
      lines: collection(
        shapes
          .map((points) => lineFeature(points, { kind: 'route', color, opacity: points === shape ? 1 : 0.3 }))
          .sort((a, b) => a.properties!.opacity - b.properties!.opacity),
      ),
      stops: collection(
        (current?.stops ?? []).map((stop, index) =>
          stopFeature(stop, index === 0 || index === last ? 'end' : 'plain'),
        ),
      ),
    };
  }, [routeId, route?.color, scheme, shapes, shape, current]);
  useMapScene(scene);

  const framed = useRef<string | null>(null);
  useEffect(() => {
    if (!shapes.length || framed.current === routeId) return;
    const box = bboxOf(shapes.flat().map(([lon, lat]) => ({ lat, lon })));
    if (!box) return;
    framed.current = routeId;
    // After the sheet took its place, so that the padding is right.
    const timer = setTimeout(() => focusMap({ bbox: box }), 60);
    return () => clearTimeout(timer);
  }, [routeId, shapes]);

  const detours = useLineDetours(routeId);
  /** Stops of this line that its vehicles probably drive around. */
  const missed = useMemo(
    () => new Set(detours?.filter(isActive).flatMap((detour) => detour.stops.filter((stop) => stop.routeIds.includes(routeId)).map((stop) => stop.id))),
    [detours, routeId],
  );
  const vehicles = live.data?.items;
  const timeline = useMemo<TimelineStop[]>(() => {
    if (!current || !shape) return [];
    const path = buildPath(shape);
    const alongs = current.stops.map((stop) => projectOnPath(path, stop.lat, stop.lon).along);
    // Vehicles do not tell their direction here: the terminus does.
    const target = current.headsign;
    const byStop = vehiclesByStop((vehicles ?? []).filter((vehicle) => vehicle.headsign === target), path, alongs);
    return current.stops.map((stop, index) => {
      const here = byStop.get(index);
      return {
        key: stop.id,
        name: placeName(stop.name),
        marked: Boolean(here),
        note: [missed.has(stop.id) && strings.detour.missed, ...(here?.map((vehicle) => strings.line.here(formatVehicleDelay(vehicle.delay))) ?? [])].filter(Boolean).join(' · '),
      };
    });
  }, [current, shape, vehicles, missed]);

  if (!route) return <SheetPending title={strings.line.title} resource={detail} />;

  const count = vehicles?.length ?? detail.data?.liveVehicles ?? null;
  const measured = vehicles?.filter((vehicle) => vehicle.delay !== null) ?? [];
  const onTime = measured.filter((vehicle) => delayState(vehicle.delay) === 'onTime').length;

  return (
    <View>
      <PeekArea>
        <SheetHeader title={placeName(route.longName)} pageTitle={`${strings.common.line(route.shortName)}, ${placeName(route.longName)}`} lead={<VehicleSign large height={48} route={route} />}>
          <RouteTags route={route} />
          <Txt token="meta">
            {/* No answer is not the same as no vehicle. */}
            {count === null ? null : count === 0 ? strings.line.none : [strings.line.live(count), measured.length > 0 && strings.line.onTime(onTime)].filter(Boolean).join(' · ')}
          </Txt>
        </SheetHeader>
        <ButtonRow>
          <FollowButton kind="route" id={routeId} name={`${route.shortName} · ${route.longName}`} />
          <Button
            label={strings.line.learnCard}
            onPress={() => router.push({ pathname: '/learn/line/[routeId]', params: { routeId } })}
          />
        </ButtonRow>
      </PeekArea>

      {detail.error && !detail.data ? <ErrorNotice error={detail.error} onRetry={detail.refresh} /> : null}
      {detours?.map((detour) => (
        <DetourRow key={detour.id} detour={detour} showLines={false} />
      ))}
      <AlertList alerts={detail.data?.alerts} showLines={false} />

      {directions && directions.length > 1 ? (
        <View style={styles.block}>
          <Segmented
            label={strings.line.direction}
            value={Math.min(direction, directions.length - 1)}
            onChange={setDirection}
            options={directions.map((item, index) => ({ value: index, label: strings.vehicle.towards(placeName(item.headsign ?? '')) }))}
          />
        </View>
      ) : null}

      <SectionTitle>{strings.line.stops}</SectionTitle>
      {current ? (
        <StopTimeline
          stops={timeline}
          now={null}
          onPress={(stopId) => router.push({ pathname: '/stop/[stopId]', params: { stopId } })}
        />
      ) : directions ? (
        <Txt>{strings.line.noStops}</Txt>
      ) : detail.error ? null : (
        <Skeleton lines={6} />
      )}
      <Meta style={styles.block}>
        {[strings.line.variant, current && !current.shape && strings.line.noShape].filter(Boolean).join(' ')}
      </Meta>
      {sameNumber > 1 ? (
        <Meta style={styles.block}>
          {strings.line.sharedNumber(route.shortName, sameNumber, carrier?.shortName)}
        </Meta>
      ) : null}
      <PastLink label={strings.line.past} routeId={routeId} />
      {photosEnabled ? (
        <LinkButton label={strings.line.photos} onPress={() => router.push({ pathname: '/photos/[routeId]', params: { routeId } })} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ block: { marginTop: space.x3 } });
