import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api';
import { userLocation } from '@/features/location';
import { EMPTY_SCENE, collection, focusMap, stopFeature, useMapScene } from '@/features/mapScene';
import { setTripPlace } from '@/features/trip';
import { departureKey, openDeparture, placeText } from '@/features/stops/NearbyStops';
import { strings } from '@/i18n';
import { useServiceNow } from '@/lib/clock';
import { formatStopName, kindsText, platformText } from '@/lib/network';
import { useResource } from '@/api/resource';
import { useStore } from '@/lib/store';
import { space } from '@/theme/tokens';
import { AlertList } from '@/features/transit/AlertRow';
import { Button, ButtonRow, LinkButton } from '@/ui/Button';
import { CarrierBadge } from '@/features/transit/CarrierBadge';
import { Chip, chipRow } from '@/ui/Chip';
import { FollowButton } from '@/features/transit/FollowButton';
import { LineSign } from '@/features/transit/LineSign';
import { Divided, SectionTitle } from '@/ui/Rows';
import { DepartureRow } from '@/features/transit/DepartureRow';
import { Segmented } from '@/ui/Segmented';
import { PeekArea } from '@/ui/Sheet';
import { SheetHeader } from '@/ui/SheetHeader';
import { SheetPending } from '@/ui/SheetPending';
import { Notice, Pending } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

const PAGE = 12;
/** Beyond this many platforms the choice would not fit on a phone. */
const MAX_PLATFORM_TABS = 4;

export default function StopPage() {
  const { stopId } = useLocalSearchParams<{ stopId: string }>();
  const now = useServiceNow();
  const [platform, setPlatform] = useState('');
  const [routeFilter, setRouteFilter] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const detail = useResource(`stop/${stopId}`, (signal) => api.stop(stopId, signal), { staleMs: 300_000 });
  const board = platform || stopId;
  const departures = useResource(`departures/${board}/${limit}`, (signal) => api.departures(board, limit, signal), {
    staleMs: 10_000,
    pollMs: 20_000,
  });
  const position = useStore(userLocation, (state) => state.position);
  const stop = detail.data?.stop;

  const scene = useMemo(
    () => ({
      ...EMPTY_SCENE,
      stops: stop
        ? collection([
            ...(detail.data?.platforms ?? []).map((item) => stopFeature({ ...item, name: '' })),
            stopFeature({ ...stop, name: formatStopName(stop.name).stop }, 'selected'),
          ])
        : null,
    }),
    [stop, detail.data?.platforms],
  );
  useMapScene(scene);
  useEffect(() => {
    if (!stop) return;
    const timer = setTimeout(() => focusMap({ lat: stop.lat, lon: stop.lon, zoom: 16 }), 60);
    return () => clearTimeout(timer);
  }, [stop]);

  if (!stop) return <SheetPending title={strings.stop.title} resource={detail} />;

  const { stop: name, locality } = formatStopName(stop.name);
  const platforms = detail.data!.platforms;
  const trains = stop.kinds?.length === 1 && stop.kinds[0] === 'train';
  const named = platforms
    .filter((item) => item.platform)
    .sort((a, b) => a.platform!.localeCompare(b.platform!, 'fr', { numeric: true }));
  const wheelchair = platform ? (platforms.find((item) => item.id === platform)?.wheelchair ?? 0) : stop.wheelchair;
  const routes = detail.data!.routes;
  const items = departures.data?.items.filter((item) => !routeFilter || item.routeId === routeFilter);

  return (
    <View>
      <PeekArea>
        <SheetHeader title={name}>
          <Meta>
            {[locality, position && placeText(position, stop)].filter(Boolean).join(' · ')}
          </Meta>
          <View style={styles.tags}>
            <CarrierBadge carrierId={stop.carrierId} />
            <Meta>{kindsText(stop.kinds)}</Meta>
          </View>
          <Txt token="meta">{strings.stop.accessible[wheelchair]}</Txt>
        </SheetHeader>
        <ButtonRow>
          <FollowButton kind="stop" id={stopId} name={stop.name} />
          <Button
            label={strings.stop.go}
            onPress={() => {
              setTripPlace('to', { lat: stop.lat, lon: stop.lon, name: [name, locality].filter(Boolean).join(', ') });
              router.navigate('/trip');
            }}
          />
        </ButtonRow>
      </PeekArea>

      <AlertList alerts={detail.data!.alerts} />

      <SectionTitle>{strings.stop.departures}</SectionTitle>
      {named.length > 1 && named.length <= MAX_PLATFORM_TABS ? (
        <Segmented
          label={strings.stop.departures}
          value={platform}
          onChange={setPlatform}
          options={[
            { value: '', label: trains ? strings.stop.allTracks : strings.stop.allPlatforms },
            ...named.map((item) => ({ value: item.id, label: platformText(item.platform, trains ? 'train' : 'bus')! })),
          ]}
        />
      ) : null}
      {routes.length > 4 ? (
        <View accessibilityLabel={strings.stop.filter} style={chipRow}>
          {routes.map((route) => {
            const active = routeFilter === route.id;
            return (
              <Chip key={route.id} label={`${strings.stop.filter} ${route.shortName}, ${route.longName}`} selected={active} onPress={() => setRouteFilter(active ? null : route.id)}>
                <LineSign route={route} />
              </Chip>
            );
          })}
        </View>
      ) : null}
      <Pending resource={departures} lines={5} />
      {items?.length === 0 ? <Notice text={strings.stop.none} /> : null}
      {items?.map((departure) => (
        <Divided key={departureKey(departure)}>
          <DepartureRow showSource departure={departure} now={now} onPress={openDeparture} />
        </Divided>
      ))}
      {departures.data && departures.data.items.length >= limit && limit < PAGE * 4 ? (
        <LinkButton label={strings.common.more} onPress={() => setLimit(limit + PAGE)} />
      ) : null}
      <Meta style={styles.note}>
        {strings.stop.accessSource}
      </Meta>
    </View>
  );
}

const styles = StyleSheet.create({
  tags: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.x2 },
  note: { marginTop: space.x4 },
});
