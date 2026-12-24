import { router } from 'expo-router';
import { Footprints } from '@/ui/icons';
import { Fragment, useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import type { PlanLeg } from '@/api/types';
import { EMPTY_SCENE, collection, focusMap, lineFeature, stopFeature, useMapScene } from '@/features/mapScene';
import { network } from '@/features/network';
import { trip } from '@/features/trip';
import { TIGHT_TRANSFER_SECONDS } from '@/features/TripResults';
import { strings } from '@/i18n';
import { bboxOf, decodePolyline } from '@/lib/geo';
import { formatHeadsign, formatStopName, kindOfRoute } from '@/lib/network';
import { useStore } from '@/lib/store';
import { formatClock, formatDuration } from '@/lib/time';
import { getSignColors } from '@/theme/signColors';
import { space } from '@/theme/tokens';
import { usePalette, useScheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { DelayText } from '@/ui/Delay';
import { LineSign } from '@/ui/LineSign';
import { VehiclePicture } from '@/ui/VehiclePicture';
import { Divider, ListRow } from '@/ui/Rows';
import { PeekArea } from '@/ui/Sheet';
import { SheetHeader } from '@/ui/SheetHeader';
import { Notice } from '@/ui/States';
import { Txt } from '@/ui/Txt';

const legPoints = (leg: PlanLeg): [number, number][] =>
  leg.shape
    ? decodePolyline(leg.shape)
    : [
        [leg.from.lon, leg.from.lat],
        [leg.to.lon, leg.to.lat],
      ];

export default function ItineraryPage() {
  const palette = usePalette();
  const scheme = useScheme();
  const itinerary = useStore(trip, (state) => state.selected);
  const routes = useStore(network, (state) => state.byId);

  const scene = useMemo(() => {
    if (!itinerary) return EMPTY_SCENE;
    const rides = itinerary.legs.filter((leg) => leg.mode === 'bus');
    return {
      ...EMPTY_SCENE,
      lines: collection(
        itinerary.legs.map((leg) =>
          lineFeature(legPoints(leg), { kind: leg.mode === 'walk' ? 'walk' : 'route', color: getSignColors(routes.get(leg.routeId ?? '')?.color, scheme).text }),
        ),
      ),
      stops: collection(
        rides.flatMap((leg) =>
          leg.stops.map((stop, index) =>
            stopFeature(
              { id: stop.stopId, name: formatStopName(stop.name).stop, lat: stop.lat, lon: stop.lon },
              index === 0 || index === leg.stops.length - 1 ? 'end' : 'plain',
            ),
          ),
        ),
      ),
    };
  }, [itinerary, routes, scheme]);
  useMapScene(scene);

  useEffect(() => {
    if (!itinerary) return;
    const box = bboxOf(itinerary.legs.flatMap((leg) => legPoints(leg).map(([lon, lat]) => ({ lat, lon }))));
    const timer = setTimeout(() => box && focusMap({ bbox: box }), 60);
    return () => clearTimeout(timer);
  }, [itinerary]);

  if (!itinerary) {
    return (
      <PeekArea>
        <SheetHeader title={strings.trip.detail} />
        <Notice text={strings.trip.expired} action={strings.tabs.trip} onAction={() => router.navigate('/trip')} />
      </PeekArea>
    );
  }

  return (
    <View>
      <PeekArea>
        <SheetHeader title={`${formatClock(itinerary.departure)} – ${formatClock(itinerary.arrival)}`}>
          <Txt token="meta">
            {[
              formatDuration(itinerary.arrival - itinerary.departure),
              itinerary.transfers === 0 ? strings.trip.direct : strings.trip.transfers(itinerary.transfers),
            ].join(' · ')}
          </Txt>
        </SheetHeader>
      </PeekArea>
      {itinerary.legs.map((leg, index) => {
        const next = itinerary.legs[index + 1];
        if (leg.mode === 'walk') {
          const place = leg.to.name ? formatStopName(leg.to.name).stop : strings.trip.destination;
          return (
            <Fragment key={index}>
              <ListRow
                lead={<Footprints size={24} strokeWidth={1.75} color={palette.accent} />}
                title={strings.trip.walkTo(formatDuration(leg.arrival - leg.departure), place)}
                detail={formatClock(leg.departure)}
              />
              <Divider />
            </Fragment>
          );
        }
        const route = routes.get(leg.routeId ?? '');
        const nextRide = itinerary.legs.slice(index + 1).find((item) => item.mode === 'bus');
        const walkBetween = next?.mode === 'walk' && nextRide ? next.arrival - next.departure : 0;
        const slack = nextRide ? nextRide.departure - leg.arrival - walkBetween : null;
        const first = leg.stops[0];
        const last = leg.stops[leg.stops.length - 1];
        return (
          <Fragment key={index}>
            <View style={styles.ride}>
              <View style={styles.lead}>
                <VehiclePicture kind={kindOfRoute(route)} height={36} />
                <LineSign route={route ?? { shortName: '?', color: null }} />
              </View>
              <View style={styles.grow}>
                <Txt token="bodyStrong">
                  {`${formatClock(leg.departure)} · ${formatStopName(leg.from.name ?? first?.name ?? '').stop}`}
                </Txt>
                <Txt>{strings.vehicle.towards(formatHeadsign(leg.headsign ?? route?.longName ?? ''))}</Txt>
                <DelayText delay={leg.delay} />
                <Txt token="meta" color="inkSecondary">
                  {strings.trip.ride(Math.max(1, leg.stops.length - 1), formatStopName(leg.to.name ?? last?.name ?? '').stop)}
                </Txt>
                <Txt token="bodyStrong">{`${formatClock(leg.arrival)} · ${formatStopName(leg.to.name ?? last?.name ?? '').stop}`}</Txt>
              </View>
            </View>
            {slack !== null && slack < TIGHT_TRANSFER_SECONDS ? (
              <Notice text={strings.trip.tight(Math.max(0, Math.floor(slack / 60)))} tone="late" />
            ) : null}
            <Divider />
          </Fragment>
        );
      })}
      <ListRow title={`${formatClock(itinerary.arrival)} · ${strings.trip.arrival}`} />
      <Button label={strings.trip.ticket} onPress={() => router.push('/tickets')} />
      <Txt token="meta" color="inkSecondary" style={styles.note}>
        {strings.trip.walking}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  ride: { flexDirection: 'row', gap: space.x3, paddingVertical: space.x3 },
  grow: { flex: 1, gap: 2 },
  lead: { alignItems: 'center', gap: space.x1 },
  note: { marginTop: space.x3 },
});
