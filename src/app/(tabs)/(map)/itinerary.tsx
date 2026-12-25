import { router } from 'expo-router';
import { Footprints } from '@/ui/icons';
import { Fragment, useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import type { PlanLeg } from '@/models/itinerary';
import { carrierNames, useCarriers } from '@/features/carriers';
import { JourneyActions } from '@/features/share/JourneyActions';
import { useSharedJourney } from '@/features/share/useSharedJourney';
import { TripDetour } from '@/features/detours/DetourNotices';
import { useTripDetours } from '@/features/detours/useDetours';
import { ModeSummary } from '@/features/ModeSummary';
import { EMPTY_SCENE, collection, focusMap, lineFeature, stopFeature, useMapScene } from '@/features/mapScene';
import { network } from '@/features/network';
import { trip } from '@/features/trip';
import { TIGHT_TRANSFER_SECONDS, departureText } from '@/features/TripResults';
import { strings } from '@/i18n';
import { placeName } from '@/i18n/names';
import { useServiceNow } from '@/lib/clock';
import { bboxOf, courseOf } from '@/lib/geo';
import { platformText } from '@/lib/network';
import { useStore } from '@/lib/store';
import { formatClock, formatDuration } from '@/lib/time';
import { walkInstruction } from '@/lib/transfer';
import { getSignColors } from '@/theme/signColors';
import { space } from '@/theme/tokens';
import { usePalette, useScheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { CarrierBadge } from '@/features/transit/CarrierBadge';
import { DelayText } from '@/ui/Delay';
import { VehicleSign } from '@/features/transit/VehicleSign';
import { Divider, ListRow } from '@/ui/Rows';
import { PeekArea } from '@/ui/Sheet';
import { SheetHeader } from '@/ui/SheetHeader';
import { SheetPending } from '@/ui/SheetPending';
import { ErrorNotice, Notice } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

const LOADING = { data: undefined, error: null, refresh: () => {} };

const legPoints = (leg: PlanLeg): [number, number][] =>
  courseOf({ shape: leg.shape, stops: leg.stops.length > 1 ? leg.stops : [leg.from, leg.to] });

export default function ItineraryPage() {
  const palette = usePalette();
  const now = useServiceNow(15_000);
  const scheme = useScheme();
  const known = useCarriers();
  const selected = useStore(trip, (state) => state.selected);
  const shared = useSharedJourney();
  // Not the last one looked at, while that of the link is on its way.
  const itinerary = shared && shared.state !== 'found' ? null : selected;
  const routes = useStore(network, (state) => state.byId);
  const detours = useTripDetours(itinerary?.legs.map((leg) => leg.tripId) ?? []);

  const scene = useMemo(() => {
    if (!itinerary) return EMPTY_SCENE;
    const rides = itinerary.legs.filter((leg) => leg.mode !== 'walk');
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
              { id: stop.stopId, name: stop.name, lat: stop.lat, lon: stop.lon },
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

  if (shared?.state === 'loading') return <SheetPending title={strings.trip.detail} resource={LOADING} />;
  if (shared?.state === 'failed' || shared?.state === 'gone') {
    return (
      <PeekArea>
        <SheetHeader title={strings.trip.detail} />
        {shared.state === 'failed' ? (
          <ErrorNotice error={shared.error} onRetry={shared.retry} />
        ) : (
          <Notice text={strings.share.journeyGone} action={strings.share.findJourney} onAction={() => router.navigate('/trip')} />
        )}
      </PeekArea>
    );
  }
  if (!itinerary) {
    return (
      <PeekArea>
        <SheetHeader title={strings.trip.detail} />
        <Notice text={strings.trip.expired} action={strings.tabs.trip} onAction={() => router.navigate('/trip')} />
      </PeekArea>
    );
  }

  const used = (itinerary.carriers ?? []).filter((id) => known.some((carrier) => carrier.id === id));
  return (
    <View>
      <PeekArea>
        <SheetHeader title={`${formatClock(itinerary.departure)} – ${formatClock(itinerary.arrival)}`}>
          <Txt token="meta">
            {[
              departureText(itinerary.departure, now),
              formatDuration(itinerary.arrival - itinerary.departure),
              itinerary.transfers === 0 ? strings.trip.direct : strings.trip.transfers(itinerary.transfers),
            ].join(' · ')}
          </Txt>
        </SheetHeader>
        <ModeSummary legs={itinerary.legs} />
        {shared?.changed ? <Notice text={strings.share.changed} tone="late" /> : null}
        <JourneyActions itinerary={itinerary} />
      </PeekArea>
      {itinerary.legs.map((leg, index) => {
        const next = itinerary.legs[index + 1];
        if (leg.mode === 'walk') {
          return (
            <Fragment key={index}>
              <ListRow
                lead={<Footprints size={24} strokeWidth={1.75} color={palette.accent} />}
                title={walkInstruction(itinerary.legs, index)}
                detail={formatClock(leg.departure)}
              />
              <Divider />
            </Fragment>
          );
        }
        const route = routes.get(leg.routeId ?? '');
        const nextRide = itinerary.legs.slice(index + 1).find((item) => item.mode !== 'walk');
        const walkBetween = next?.mode === 'walk' && nextRide ? next.arrival - next.departure : 0;
        const slack = nextRide ? nextRide.departure - leg.arrival - walkBetween : null;
        const boarding = platformText(leg.from.platform, leg.mode);
        const alighting = platformText(leg.to.platform, leg.mode);
        const first = leg.stops[0];
        const last = leg.stops[leg.stops.length - 1];
        return (
          <Fragment key={index}>
            <View style={styles.ride}>
              <View style={styles.sign}>
                <VehicleSign height={36} route={route} />
                <CarrierBadge carrierId={leg.carrierId} />
              </View>
              <View style={styles.grow}>
                <Txt token="bodyStrong">
                  {`${formatClock(leg.departure)} · ${placeName(leg.from.name ?? first?.name ?? '')}`}
                </Txt>
                {boarding ? <Txt token="label">{boarding}</Txt> : null}
                <Txt>{strings.vehicle.towards(placeName(leg.headsign ?? route?.longName ?? ''))}</Txt>
                <DelayText delay={leg.delay} />
                <Meta>
                  {strings.trip.ride(Math.max(1, leg.stops.length - 1), placeName(leg.to.name ?? last?.name ?? ''))}
                </Meta>
                <Txt token="bodyStrong">{`${formatClock(leg.arrival)} · ${placeName(leg.to.name ?? last?.name ?? '')}`}</Txt>
                {alighting ? <Txt token="label">{alighting}</Txt> : null}
              </View>
            </View>
            <TripDetour leg={leg} line={route?.shortName ?? '?'} detours={detours} />
            {slack !== null && slack < TIGHT_TRANSFER_SECONDS ? (
              <Notice text={strings.trip.tight(Math.max(0, Math.floor(slack / 60)))} tone="late" />
            ) : null}
            <Divider />
          </Fragment>
        );
      })}
      <ListRow title={`${formatClock(itinerary.arrival)} · ${strings.trip.arrival}`} />
      {used.length > 1 ? (
        <Notice text={`${strings.trip.ticketEach}. ${strings.trip.ticketEachDetail(carrierNames(used))}`} />
      ) : null}
      <Button
        label={strings.trip.ticket}
        onPress={() => router.push({ pathname: '/tickets', params: used.length ? { carriers: used.join(',') } : {} })}
      />
      <Meta style={styles.note}>
        {strings.trip.walking}
      </Meta>
    </View>
  );
}

const styles = StyleSheet.create({
  ride: { flexDirection: 'row', gap: space.x3, paddingVertical: space.x3 },
  sign: { alignItems: 'center', gap: space.x1 },
  grow: { flex: 1, gap: 2 },
  note: { marginTop: space.x3 },
});
