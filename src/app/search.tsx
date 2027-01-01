import { FlashList } from '@shopify/flash-list';
import { Stack, useLocalSearchParams, router } from 'expo-router';
import { BriefcaseBusiness, House, LocateFixed, MapPin, MapPinned, Search, Signpost, X } from '@/ui/icons';
import type { LucideIcon } from '@/ui/icons';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, TextInput, View } from 'react-native';
import { NetworkError } from '@/api/client';
import { api } from '@/api';
import type { GeoPlace } from '@/models/place';
import type { Route } from '@/models/route';
import type { Stop } from '@/models/stop';
import { follows, followedRouteIds } from '@/features/follows';
import { locate } from '@/features/location';
import { StopRow } from '@/features/stops/StopRow';
import { goBack, openInTabs, openLine, openStop } from '@/features/navigation';
import { network, searchRoutes } from '@/features/network';
import { preferences, rememberSearch } from '@/features/preferences';
import type { RecentSearch } from '@/features/preferences';
import { applyPlace, picked, picksPlace, readPick, showPoint } from '@/features/picker';
import type { Pick } from '@/features/picker';
import { looksLikeAddress, lacksNumber, placeLines, places, rememberPlace, useAddressAttribution, useAddresses, withoutNumbers } from '@/features/places';
import type { TripPlace } from '@/features/trip';
import { strings } from '@/i18n';
import { placeName } from '@/i18n/names';
import { useResource } from '@/api/resource';
import { useStore } from '@/lib/store';
import { radius, size, space, type as typeTokens } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { IconButton, LinkButton } from '@/ui/Button';
import { Divider, ListRow, SectionTitle } from '@/ui/Rows';
import { RouteRow } from '@/features/transit/RouteRow';
import { Screen } from '@/ui/Screen';
import { ErrorNotice, Notice } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

const DEBOUNCE_MS = 200;
/** The server refuses more. */
const MAX_QUERY = 100;

/** The sheet of a point opens on the map, at its centre. */
function showCenter() {
  const { lastView } = preferences.get();
  if (lastView) showPoint(lastView.center);
  else openInTabs('/');
}

type Item =
  | { type: 'title'; key: string; text: string; clear?: () => void }
  | { type: 'route'; key: string; route: Route }
  | { type: 'stop'; key: string; stop: Stop }
  | { type: 'recent'; key: string; recent: RecentSearch }
  | { type: 'address'; key: string; place: GeoPlace }
  | { type: 'action'; key: string; icon: LucideIcon; title: string; detail?: string; run: () => void }
  | { type: 'note'; key: string; text: string }
  | { type: 'more'; key: string };

/** Stops shown before the addresses, so that both can be seen at once. */
const FIRST_STOPS = 5;
const ADDRESS_ICONS: Record<GeoPlace['kind'], LucideIcon> = { address: House, street: Signpost, place: MapPinned, stop: MapPin };

function StopItem({ stop, onPress }: { stop: React.ComponentProps<typeof StopRow>['stop']; onPress: () => void }) {
  const palette = usePalette();
  return (
    <StopRow
      stop={stop}
      lead={
        <View style={styles.pin}>
          <MapPin size={size.icon} strokeWidth={1.75} color={palette.inkSecondary} />
        </View>
      }
      onPress={onPress}
    />
  );
}

function PlaceRow({ icon: Icon, title, detail, spoken, onPress }: { icon: LucideIcon; title: string; detail?: string; spoken?: string; onPress: () => void }) {
  const palette = usePalette();
  return (
    <ListRow
      lead={
        <View style={styles.pin}>
          <Icon size={size.icon} strokeWidth={1.75} color={palette.inkSecondary} />
        </View>
      }
      title={title}
      detail={detail}
      label={spoken}
      onPress={onPress}
    />
  );
}

const TITLES: Record<Pick, () => string> = {
  from: () => strings.trip.pickFrom,
  to: () => strings.trip.pickTo,
  zone: () => strings.zone.search,
  home: () => strings.places.pickHome,
  work: () => strings.places.pickWork,
  route: () => strings.board.needRoute,
  stop: () => strings.board.needStop,
  stopTo: () => strings.commute.toStop,
  area: () => strings.screens.pickPlace,
};

export default function SearchScreen() {
  const palette = usePalette();
  /** When set, the page picks a place for the trip instead of opening it. */
  const pick = readPick(useLocalSearchParams<{ pick?: string }>().pick);
  const forPlace = pick !== undefined && picksPlace(pick);
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const routes = useStore(network, (state) => state.items);
  const followed = useStore(follows, (state) => state.items);
  const recent = useStore(preferences, (state) => state.recent);
  const saved = useStore(places, (state) => state);
  const [allStops, setAllStops] = useState(false);
  const [notLocated, setNotLocated] = useState(false);
  const attribution = useAddressAttribution();

  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text]);

  const wantsAddress = pick === undefined || forPlace;
  const mayBeAddress = looksLikeAddress(query);
  const addresses = useAddresses(wantsAddress || (mayBeAddress && pick !== 'route') ? query : null);
  // This search puts the text in a URL: it never gets what may be an address.
  const publicQuery = mayBeAddress ? (addresses.supported ? '' : withoutNumbers(query)) : query;
  const remote = useResource(
    publicQuery.length >= 2 && pick !== 'route' ? `search/${publicQuery.toLowerCase()}` : null,
    (signal) => api.search(publicQuery, signal),
    { staleMs: 600_000 },
  );

  const takePlace = useCallback(
    (place: TripPlace, fromSearch: boolean) => {
      if (forPlace) return applyPlace(pick, place, fromSearch);
      if (fromSearch) rememberPlace(place);
      showPoint(place);
    },
    [pick, forPlace],
  );
  const chooseStop = useCallback(
    (stop: Stop) => {
      if (pick === 'stop' || pick === 'stopTo') {
        picked.set({ [pick]: { id: stop.id, name: stop.name } });
        return goBack();
      }
      if (pick !== 'home' && pick !== 'work') rememberSearch({ kind: 'stop', id: stop.id, name: stop.name });
      if (!pick) return openStop(stop.id);
      applyPlace(pick, { lat: stop.lat, lon: stop.lon, name: stop.name }, false);
    },
    [pick],
  );
  const chooseRoute = useCallback(
    (route: Route) => {
      if (pick === 'route') {
        picked.set({ route });
        return goBack();
      }
      rememberSearch({ kind: 'route', id: route.id, name: route.longName });
      openLine(route.id);
    },
    [pick],
  );
  const chooseRecent = useCallback(
    async (item: RecentSearch) => {
      if (item.kind === 'route') return openLine(item.id);
      if (!pick) return openStop(item.id);
      const detail = await api.stop(item.id).catch(() => null);
      if (detail) chooseStop(detail.stop);
      else setText(item.name);
    },
    [pick, chooseStop],
  );
  const takeMyPosition = useCallback(async () => {
    const position = await locate();
    setNotLocated(!position);
    if (position) takePlace({ ...position, name: strings.location.mine }, false);
  }, [takePlace]);

  const items = useMemo<Item[]>(() => {
    const title = (key: string, label: string, clear?: () => void): Item => ({ type: 'title', key, text: label, clear });
    if (!query) {
      const list: Item[] = [];
      if (forPlace) {
        list.push({ type: 'action', key: 'mine', icon: LocateFixed, title: strings.location.mine, run: () => void takeMyPosition() });
        if (pick === 'area') {
          const center = preferences.get().lastView?.center;
          if (center) list.push({ type: 'action', key: 'point', icon: MapPinned, title: strings.screens.mapCenter, detail: strings.screens.mapCenterDetail, run: () => takePlace({ ...center, name: '' }, false) });
        }
        if (pick === 'from' || pick === 'to') {
          list.push({ type: 'action', key: 'point', icon: MapPinned, title: strings.search.onMap, detail: strings.map.usePointDetail, run: showCenter });
          for (const [side, icon] of [['home', House], ['work', BriefcaseBusiness]] as const) {
            const place = saved[side];
            list.push({
              type: 'action',
              key: side,
              icon,
              title: strings.places[side],
              detail: place ? placeName(place.name) : strings.places.none,
              run: () => (place ? takePlace({ ...place, name: strings.places[side] }, false) : router.push({ pathname: '/search', params: { pick: side } })),
            });
          }
        }
      }
      const known = recent.filter((item) => !pick || (item.kind === 'stop' && pick !== 'route') || (item.kind === 'route' && pick === 'route'));
      if (known.length) {
        list.push(title('recent', strings.search.recent, () => preferences.set({ recent: [] })));
        list.push(...known.map((item): Item => ({ type: 'recent', key: `${item.kind}/${item.id}`, recent: item })));
      }
      if ((forPlace || !pick) && saved.recent.length) {
        list.push(title('recent-places', strings.places.recent, () => places.set({ recent: [] })));
        list.push(
          ...saved.recent.map((place): Item => ({ type: 'action', key: `${place.lat},${place.lon}`, icon: MapPin, title: placeName(place.name), run: () => takePlace(place, true) })),
        );
      }
      return list;
    }
    const lines = pick && pick !== 'route' ? [] : searchRoutes(routes, query, followedRouteIds(followed));
    const stops = (publicQuery ? remote.data?.stops : addresses.data?.stops) ?? [];
    const found = (wantsAddress && addresses.data?.places) || [];
    const shownStops = found.length && !allStops ? stops.slice(0, FIRST_STOPS) : stops;
    return [
      ...(lines.length ? [title('lines', strings.search.lines)] : []),
      ...lines.map((route): Item => ({ type: 'route', key: route.id, route })),
      ...(stops.length ? [title('stops', strings.search.stops)] : []),
      ...shownStops.map((stop): Item => ({ type: 'stop', key: `stop/${stop.id}`, stop })),
      ...(shownStops.length < stops.length ? [{ type: 'more', key: 'more' } as Item] : []),
      ...(found.length ? [title('addresses', strings.search.addresses)] : []),
      ...(lacksNumber(query, found) ? [{ type: 'note', key: 'number', text: strings.search.numberUnknown } as Item] : []),
      ...found.map((place, index): Item => ({ type: 'address', key: `address/${index}/${place.lat},${place.lon}`, place })),
      ...(found.length ? [{ type: 'note', key: 'attribution', text: attribution } as Item] : []),
    ];
  }, [query, publicQuery, wantsAddress, recent, pick, forPlace, routes, followed, remote.data, addresses.data, allStops, attribution, saved, takePlace, takeMyPosition]);

  const renderItem = useCallback(
    ({ item }: { item: Item }) => {
      if (item.type === 'title') {
        return (
          <SectionTitle action={item.clear ? <LinkButton label={strings.search.clearRecent} onPress={item.clear} /> : undefined}>
            {item.text}
          </SectionTitle>
        );
      }
      if (item.type === 'route') return <RouteRow route={item.route} onPress={chooseRoute} />;
      if (item.type === 'stop') return <StopItem stop={item.stop} onPress={() => chooseStop(item.stop)} />;
      if (item.type === 'more') return <LinkButton label={strings.search.moreStops} onPress={() => setAllStops(true)} />;
      if (item.type === 'note') {
        return (
          <Meta style={styles.footer}>
            {item.text}
          </Meta>
        );
      }
      if (item.type === 'action') return <PlaceRow icon={item.icon} title={item.title} detail={item.detail} onPress={item.run} />;
      if (item.type === 'address') {
        const { place } = item;
        const { title, detail } = placeLines(place);
        return (
          <PlaceRow
            icon={ADDRESS_ICONS[place.kind] ?? MapPin}
            title={title}
            detail={detail}
            spoken={`${strings.search.place[place.kind]} ${place.label}`}
            onPress={() => takePlace({ lat: place.lat, lon: place.lon, name: place.label }, true)}
          />
        );
      }
      const route = item.recent.kind === 'route' ? network.get().byId.get(item.recent.id) : undefined;
      return route ? <RouteRow route={route} onPress={chooseRoute} /> : <StopItem stop={{ name: item.recent.name }} onPress={() => void chooseRecent(item.recent)} />;
    },
    [chooseRecent, chooseRoute, chooseStop, takePlace],
  );

  const settled =
    (publicQuery.length < 2 || pick === 'route' || Boolean(remote.data || remote.error)) &&
    (query.length < 3 || !addresses.supported || !(wantsAddress || mayBeAddress) || pick === 'route' || Boolean(addresses.data || addresses.error || addresses.waiting));
  const hint = pick === 'route' ? strings.search.hintRoute : pick === 'stop' || pick === 'stopTo' ? strings.search.hintStop : pick ? strings.search.hintPlace : strings.search.hint;
  const placeholder = forPlace ? strings.trip.choose : pick === 'route' ? strings.board.needRoute : pick ? strings.commute.choose : strings.search.placeholder;
  return (
    <Screen scroll={false}>
      <Stack.Screen options={{ title: pick ? TITLES[pick]() : strings.search.title }} />
      <View style={[styles.field, { borderColor: palette.accent, backgroundColor: palette.raised }]}>
        <Search size={size.icon} strokeWidth={1.75} color={palette.inkSecondary} />
        <TextInput
          autoFocus
          value={text}
          onChangeText={(value) => {
            setText(value);
            setAllStops(false);
          }}
          placeholder={placeholder}
          placeholderTextColor={palette.inkSecondary}
          accessibilityLabel={placeholder}
          autoCorrect={false}
          maxLength={MAX_QUERY}
          returnKeyType="search"
          selectionColor={palette.accent}
          style={[typeTokens.body, styles.input, { color: palette.ink }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
        />
        {text ? <IconButton label={strings.search.clearText} icon={X} onPress={() => setText('')} /> : null}
      </View>
      {remote.error ? (
        remote.error instanceof NetworkError ? <Notice text={strings.search.offline} /> : <ErrorNotice error={remote.error} onRetry={remote.refresh} />
      ) : null}
      {notLocated ? <Notice text={strings.location.denied} /> : null}
      {wantsAddress && addresses.supported && (addresses.error || addresses.waiting) && !remote.error ? <Notice text={strings.search.addressFailed} /> : null}
      <View style={styles.list}>
        <FlashList
          data={items}
          renderItem={renderItem}
          keyExtractor={(item) => item.key}
          getItemType={(item) => item.type}
          ItemSeparatorComponent={Divider}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            query ? (
              settled ? (
                <Notice text={strings.search.empty(query)} />
              ) : null
            ) : (
              <View style={styles.hint}>
                <Txt color="inkSecondary">{hint}</Txt>
              </View>
            )
          }
          ListFooterComponent={
            wantsAddress && !addresses.supported ? (
              <Meta style={styles.footer}>
                {strings.search.noAddress}
              </Meta>
            ) : null
          }
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  field: {
    minHeight: size.touch + 4,
    borderWidth: 2,
    borderRadius: radius.control,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.x2,
    paddingLeft: space.x3,
  },
  input: { flex: 1, minWidth: 0, minHeight: size.touch },
  list: { flex: 1, marginTop: space.x2 },
  hint: { paddingVertical: space.x4 },
  footer: { paddingVertical: space.x4 },
  pin: { width: 38, alignItems: 'center' },
});
