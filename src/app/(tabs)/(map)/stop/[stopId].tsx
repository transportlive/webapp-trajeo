import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api';
import { userLocation } from '@/features/location';
import { StopDetours } from '@/features/detours/DetourNotices';
import { EMPTY_SCENE, collection, focusMap, stopFeature, useMapScene } from '@/features/mapScene';
import { setTripPlace } from '@/features/trip';
import { departureKey, openDeparture, placeText } from '@/features/stops/NearbyStops';
import { strings } from '@/i18n';
import { placeName } from '@/i18n/names';
import { compareNumbers } from '@/i18n/formats';
import { useServiceNow } from '@/lib/clock';
import { groupLines } from '@/lib/lineGroups';
import { kindsText, platformText } from '@/lib/network';
import { useResource } from '@/api/resource';
import { useStore } from '@/lib/store';
import { space } from '@/theme/tokens';
import { StopAlerts } from '@/features/transit/StopAlerts';
import { StopActions } from '@/features/share/StopActions';
import { Button, LinkButton } from '@/ui/Button';
import { CarrierBadge } from '@/features/transit/CarrierBadge';
import { FollowButton } from '@/features/transit/FollowButton';
import { LineFilter, LineFilterToggle } from '@/features/transit/LineFilter';
import { Divided, SectionTitle } from '@/ui/Rows';
import { DepartureRow } from '@/features/transit/DepartureRow';
import { Segmented } from '@/ui/Segmented';
import { PeekArea } from '@/ui/Sheet';
import { SheetHeader } from '@/ui/SheetHeader';
import { SheetPending } from '@/ui/SheetPending';
import { Notice, Pending } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

const PAGE = 12;
/** Passages looked through for one line: it may be far behind the others. */
const MAX_PASSAGES = PAGE * 4;
/** With so few lines the list is read at a glance. */
const MAX_UNFILTERED_LINES = 4;
/** Beyond this many platforms the choice would not fit on a phone. */
const MAX_PLATFORM_TABS = 4;

export default function StopPage() {
  const { stopId } = useLocalSearchParams<{ stopId: string }>();
  const now = useServiceNow();
  const [platform, setPlatform] = useState('');
  const [lineFilter, setLineFilter] = useState<string | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const detail = useResource(`stop/${stopId}`, (signal) => api.stop(stopId, signal), { staleMs: 300_000 });
  const board = platform || stopId;
  const asked = lineFilter ? MAX_PASSAGES : limit;
  const departures = useResource(`departures/${board}/${asked}`, (signal) => api.departures(board, asked, signal), {
    staleMs: 10_000,
    pollMs: 20_000,
  });
  const position = useStore(userLocation, (state) => state.position);
  const stop = detail.data?.stop;

  const groups = useMemo(() => groupLines(detail.data?.routes ?? []), [detail.data?.routes]);

  const scene = useMemo(
    () => ({
      ...EMPTY_SCENE,
      stops: stop
        ? collection([
            ...(detail.data?.platforms ?? []).map((item) => stopFeature({ ...item, name: '' })),
            stopFeature(stop, 'selected'),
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
    const gone = { text: strings.share.stopGone, action: strings.share.findStop, onAction: () => router.push('/search') };
    return <SheetPending title={strings.stop.title} resource={detail} gone={gone} />;
  }

  const platforms = detail.data!.platforms;
  const trains = stop.kinds?.length === 1 && stop.kinds[0] === 'train';
  const named = platforms
    .filter((item) => item.platform)
    .sort((a, b) => compareNumbers(a.platform!, b.platform!));
  const wheelchair = platform ? (platforms.find((item) => item.id === platform)?.wheelchair ?? 0) : stop.wheelchair;
  const filtered = groups.length > MAX_UNFILTERED_LINES;
  const wanted = groups.find((group) => group.key === lineFilter)?.ids;
  const items = departures.data?.items.filter((item) => !wanted || wanted.includes(item.routeId));

  return (
    <View>
      <PeekArea>
        <SheetHeader title={placeName(stop.name)}>
          {position ? <Meta>{placeText(position, stop)}</Meta> : null}
          <View style={styles.tags}>
            <CarrierBadge carrierId={stop.carrierId} />
            <Meta>{kindsText(stop.kinds)}</Meta>
          </View>
          <Txt token="meta">{strings.stop.accessible[wheelchair]}</Txt>
        </SheetHeader>
        <StopActions id={stopId} name={placeName(stop.name)}>
          <FollowButton kind="stop" id={stopId} name={stop.name} />
          <Button
            label={strings.stop.go}
            onPress={() => {
              setTripPlace('to', { lat: stop.lat, lon: stop.lon, name: stop.name });
              router.navigate('/trip');
            }}
          />
        </StopActions>
      </PeekArea>

      <StopDetours stopId={stopId} />
      <StopAlerts alerts={detail.data!.alerts} stopId={stopId} platforms={platforms.length} />

      <SectionTitle action={filtered ? <LineFilterToggle open={filterOpen} onToggle={() => setFilterOpen(!filterOpen)} /> : null}>
        {strings.stop.departures}
      </SectionTitle>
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
      {filtered ? (
        <LineFilter
          groups={groups}
          open={filterOpen}
          value={lineFilter}
          onChange={(key) => {
            setLineFilter(key);
            setFilterOpen(false);
          }}
        />
      ) : null}
      <Pending resource={departures} lines={5} />
      {items?.length === 0 ? <Notice text={wanted ? strings.stop.noneOfLine : strings.stop.none} /> : null}
      {items?.map((departure) => (
        <Divided key={departureKey(departure)}>
          <DepartureRow showSource departure={departure} now={now} onPress={openDeparture} />
        </Divided>
      ))}
      {departures.data && departures.data.items.length >= asked && asked < MAX_PASSAGES ? (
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
