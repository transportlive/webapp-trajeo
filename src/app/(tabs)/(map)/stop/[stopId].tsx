import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api/endpoints';
import { userLocation } from '@/features/location';
import { EMPTY_SCENE, collection, focusMap, stopFeature, useMapScene } from '@/features/mapScene';
import { setTripPlace } from '@/features/trip';
import { openDeparture, placeText } from '@/features/stops/NearbyStops';
import { strings } from '@/i18n';
import { useServiceNow } from '@/lib/clock';
import { formatStopName } from '@/lib/network';
import { useResource } from '@/lib/resource';
import { useStore } from '@/lib/store';
import { radius, space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { AlertRow } from '@/ui/AlertRow';
import { Button, ButtonRow, LinkButton } from '@/ui/Button';
import { FollowButton } from '@/ui/FollowButton';
import { LineSign } from '@/ui/LineSign';
import { Pressy } from '@/ui/Pressy';
import { DepartureRow, Divider, SectionTitle } from '@/ui/Rows';
import { Segmented } from '@/ui/Segmented';
import { PeekArea } from '@/ui/Sheet';
import { SheetHeader } from '@/ui/SheetHeader';
import { ErrorNotice, Notice, Skeleton } from '@/ui/States';
import { Txt } from '@/ui/Txt';

const PAGE = 12;
/** Beyond this many platforms the choice would not fit on a phone. */
const MAX_PLATFORM_TABS = 4;

export default function StopPage() {
  const { stopId } = useLocalSearchParams<{ stopId: string }>();
  const palette = usePalette();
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

  if (!stop) {
    return (
      <PeekArea>
        <SheetHeader title={detail.error ? strings.stop.title : strings.common.loading} />
        {detail.error ? <ErrorNotice error={detail.error} onRetry={detail.refresh} /> : <Skeleton lines={3} />}
      </PeekArea>
    );
  }

  const { stop: name, locality } = formatStopName(stop.name);
  const platforms = detail.data!.platforms;
  const named = platforms.filter((item) => item.platform);
  const wheelchair = platform ? (platforms.find((item) => item.id === platform)?.wheelchair ?? 0) : stop.wheelchair;
  const routes = detail.data!.routes;
  const items = departures.data?.items.filter((item) => !routeFilter || item.routeId === routeFilter);

  return (
    <View>
      <PeekArea>
        <SheetHeader title={name}>
          <Txt token="meta" color="inkSecondary">
            {[locality, position && placeText(position, stop)].filter(Boolean).join(' · ')}
          </Txt>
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

      {detail.data!.alerts.map((alert) => (
        <View key={alert.id}>
          <AlertRow alert={alert} />
          <Divider />
        </View>
      ))}

      <SectionTitle>{strings.stop.departures}</SectionTitle>
      {named.length > 1 && named.length <= MAX_PLATFORM_TABS ? (
        <Segmented
          label={strings.stop.departures}
          value={platform}
          onChange={setPlatform}
          options={[
            { value: '', label: strings.stop.allPlatforms },
            ...named.map((item) => ({ value: item.id, label: strings.stop.platform(item.platform!) })),
          ]}
        />
      ) : null}
      {routes.length > 4 ? (
        <View accessibilityLabel={strings.stop.filter} style={styles.filters}>
          {routes.map((route) => {
            const active = routeFilter === route.id;
            return (
              <Pressy
                key={route.id}
                accessibilityLabel={`${strings.stop.filter} ${route.shortName}, ${route.longName}`}
                accessibilityState={{ selected: active }}
                onPress={() => setRouteFilter(active ? null : route.id)}
                style={[styles.filter, { borderColor: active ? palette.accent : 'transparent' }]}
              >
                <LineSign route={route} />
              </Pressy>
            );
          })}
        </View>
      ) : null}
      {departures.error && !departures.data ? <ErrorNotice error={departures.error} onRetry={departures.refresh} /> : null}
      {!items && !departures.error ? <Skeleton lines={5} /> : null}
      {items?.length === 0 ? <Notice text={strings.stop.none} /> : null}
      {items?.map((departure) => (
        <View key={`${departure.tripId}/${departure.stopId}/${departure.scheduled}`}>
          <DepartureRow departure={departure} now={now} onPress={openDeparture} />
          <Divider />
        </View>
      ))}
      {departures.data && departures.data.items.length >= limit && limit < PAGE * 4 ? (
        <LinkButton label={strings.common.more} onPress={() => setLimit(limit + PAGE)} />
      ) : null}
      <Txt token="meta" color="inkSecondary" style={styles.note}>
        {strings.stop.accessSource}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: space.x1, marginVertical: space.x2 },
  filter: { minWidth: 48, minHeight: 48, padding: 5, borderWidth: 2, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
  note: { marginTop: space.x4 },
});
