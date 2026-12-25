import { router } from 'expo-router';
import { Funnel, History, Layers, List, LocateFixed, Minus, Navigation, Plus, Search, X } from '@/ui/icons';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { connectivity } from '@/api/client';
import { useCarriers, useMapFilter } from '@/features/carriers';
import { useFeedMode } from '@/features/config';
import { locate, userLocation } from '@/features/location';
import { FilterPanel, LayersPanel, useFloating } from '@/features/map/MapPanels';
import { PanelToggle } from '@/features/map/PanelToggle';
import { liveStatus, mapDriver } from '@/features/mapDriver';
import { focusMap } from '@/features/mapScene';
import { useRareNotice, useStaleAfter } from '@/features/pace';
import { pastState } from '@/features/past';
import { preferences } from '@/features/preferences';
import { TrafficNotice } from '@/features/traffic/TrafficParts';
import { view3d } from '@/features/view3d';
import { strings } from '@/i18n';
import { useServiceNow } from '@/lib/clock';
import { NO_FILTER, isFiltered } from '@/lib/networkFilter';
import { useStore } from '@/lib/store';
import { formatAge, formatClock, formatDay } from '@/lib/time';
import type { MapView } from '@/map/types';
import { radius, size, space } from '@/theme/tokens';
import { useLayout, usePalette, useScreenReader } from '@/theme/useTheme';
import { IconButton, LinkButton } from '@/ui/Button';
import { Pressy } from '@/ui/Pressy';
import { SwitchRow } from '@/ui/Rows';
import { Txt } from '@/ui/Txt';

/** A phone at 200 % in a browser: the card and a full column would hide the map. */
const NARROW = 300;
/** Under this height the map is only a strip above the sheet: nothing floats on it but its sources and the button of the sheet. */
const MIN_FREE = 2 * size.touch + space.x2;
/** Beside the panel of a wide screen, its button comes before the card. */
const BESIDE_TOGGLE = size.touch + space.x2;
const REFUSAL_MS = 10_000;
/** The bodies appear from this zoom. */
const BODIES_MIN_ZOOM = 15.8;
/** A vehicle and the streets around it, with its body in 3D. */
const NEAREST_ZOOM = 16.5;

export function PastFrame() {
  const palette = usePalette();
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderWidth: 3, borderColor: palette.past }]} />;
}

function PastBanner({ title, onClose, onHeight }: { title: string; onClose: () => void; onHeight: (height: number) => void }) {
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const at = useStore(pastState, (state) => state.at);
  return (
    <View onLayout={({ nativeEvent }) => onHeight(nativeEvent.layout.height)} style={[styles.past, { backgroundColor: palette.past, paddingTop: insets.top }]}>
      <Txt token="bodyStrong" color="pastOn" style={styles.grow}>
        {`${title}${at ? ` · ${formatDay(at)}, ${formatClock(at)}` : ''}`}
      </Txt>
      <IconButton label={strings.common.close} icon={X} color="pastOn" onPress={onClose} />
    </View>
  );
}

function Counter({ left, onShowNearest }: { left: number; onShowNearest: () => void }) {
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const floating = useFloating();
  const now = useServiceNow(5_000);
  const { state, feedTime, visible, hasFrame } = useStore(liveStatus, (status) => status);
  const offline = useStore(connectivity, (status) => status.offline);
  const lateOnly = useStore(preferences, (prefs) => prefs.lateOnly);
  const followedOnly = useStore(preferences, (prefs) => prefs.followedOnly);
  const mode = useFeedMode();
  const rare = useRareNotice();
  const staleAfter = useStaleAfter();
  const picked = useMapFilter();
  const filters = picked.carriers.length + picked.kinds.length + Number(lateOnly) + Number(followedOnly);
  const filtered = filters > 0;

  const count = lateOnly ? strings.map.counterLate(visible) : followedOnly ? strings.map.counterFollowed(visible) : strings.map.counter(visible, mode === 'live');
  const title = !hasFrame ? strings.map.loading : visible === 0 && !filtered ? strings.map.none : count;
  const age = now - feedTime;
  useEffect(() => () => mapDriver.setCover('card', null), []);
  // One line: the card stands on the map. The page behind it says what a demonstration is.
  const line = [mode === 'replay' && strings.map.demo, hasFrame && formatAge(age)].filter(Boolean).join(' · ');
  const problem = !hasFrame
    ? state === 'waiting' || offline
      ? strings.errors.network
      : null
    : state === 'waiting' || state === 'connecting'
      ? strings.map.reconnecting
      : age > staleAfter
        ? strings.errors.feedStale(formatClock(feedTime))
        : null;

  return (
    <View
      onLayout={({ nativeEvent: { layout } }) => {
        const top = insets.top + space.x2;
        mapDriver.setCover('card', { left, top, right: left + layout.width, bottom: top + layout.height });
      }}
      style={[styles.counter, floating]}
    >
      <Pressy
        onPress={() => router.push('/network')}
        accessibilityLabel={[title, hasFrame && formatAge(age), mode === 'replay' && strings.map.replay].filter(Boolean).join(', ')}
        accessibilityHint={strings.map.openNetwork}
        style={styles.counterButton}
      >
        <Txt token="bodyStrong">{title}</Txt>
        {line ? (
          <Txt token="label" color="inkSecondary">
            {line}
          </Txt>
        ) : null}
      </Pressy>
      {hasFrame && visible === 0 && !filtered ? (
        <View style={[styles.nearest, { borderTopColor: palette.lineSubtle }]}>
          <LinkButton label={strings.map.showNearest} onPress={onShowNearest} />
        </View>
      ) : null}
      {problem ? (
        <View accessibilityLiveRegion="polite" style={[styles.problem, { borderTopColor: palette.lineSubtle }]}>
          <Txt token="meta" color="late">
            {problem}
          </Txt>
        </View>
      ) : null}
      {rare && hasFrame ? (
        <View style={[styles.problem, { borderTopColor: palette.lineSubtle }]}>
          <Txt token="label" color="inkSecondary">{rare}</Txt>
        </View>
      ) : null}
      {filtered ? (
        <View style={[styles.problem, styles.filters, { borderTopColor: palette.lineSubtle }]}>
          <Txt token="label" color="inkSecondary">{strings.carriers.filterCount(filters)}</Txt>
          <LinkButton label={strings.common.showAll} onPress={() => preferences.set({ lateOnly: false, followedOnly: false, mapFilter: NO_FILTER })} />
        </View>
      ) : null}
    </View>
  );
}

/** Everything that floats above the map. */
export function MapChrome({ view, mapHeight, isPast, hasPast, pastTitle, onPastClose, basemapFailed, bottom, collapsed, onTogglePanel, canRecenter, onRecenter, onToggle3D, onZoom }: {
  view: MapView | null;
  mapHeight: number;
  isPast: boolean;
  /** The service lets the past be played. */
  hasPast: boolean;
  pastTitle: string;
  onPastClose: () => void;
  basemapFailed: boolean;
  /** Height hidden by the sheet, null when it covers the map. */
  bottom: number | null;
  /** The panel, or the sheet, is put away. */
  collapsed: boolean;
  onTogglePanel: () => void;
  canRecenter: boolean;
  onRecenter: () => void;
  onToggle3D: () => void;
  onZoom: (delta: number) => void;
}) {
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const floating = useFloating();
  const { wide, width } = useLayout();
  const [panel, setPanel] = useState<'layers' | 'filter' | null>(null);
  const picked = useMapFilter();
  const known = useCarriers();
  const hasFilter = known.length > 0;
  const zoomPreference = useStore(preferences, (state) => state.zoomButtons);
  const screenReader = useScreenReader();
  const { three, busy: loading3D, failed: failed3D } = useStore(view3d, (state) => state);
  const locating = useStore(userLocation, (state) => state.busy);
  // Said where it was asked for, then gone: the map works without a position.
  const [refusal, setRefusal] = useState<string | null>(null);
  useEffect(() => {
    if (!refusal) return;
    const timer = setTimeout(() => setRefusal(null), REFUSAL_MS);
    return () => clearTimeout(timer);
  }, [refusal]);
  const [strip, setStrip] = useState<{ width: number; height: number } | null>(null);
  useEffect(() => {
    if (!strip) return;
    const end = mapHeight - (bottom ?? 0) - space.x1;
    mapDriver.setCover('attribution', { left: space.x2, right: space.x2 + strip.width, top: end - strip.height, bottom: end });
  }, [strip, bottom, mapHeight]);
  const [banner, setBanner] = useState(insets.top + size.touch);
  const zoomButtons = zoomPreference || screenReader || wide;
  const top = isPast ? banner + space.x2 : insets.top + space.x2;
  const toggleTop = wide ? top : mapHeight - (bottom ?? 0) - space.x1 - size.touch;
  const toggleLeft = wide ? 0 : width - space.x2 - size.touch;
  useEffect(() => {
    mapDriver.setCover('toggle', { left: toggleLeft, top: toggleTop, right: toggleLeft + size.touch, bottom: toggleTop + size.touch });
  }, [toggleLeft, toggleTop]);
  if (bottom === null && !wide) return null;

  const toggle = <PanelToggle collapsed={collapsed} onPress={onTogglePanel} />;
  const left = wide ? BESIDE_TOGGLE : space.x3;
  const free = mapHeight - (bottom ?? 0) - top - (wide ? 0 : size.touch + space.x2);
  const searches = collapsed && !isPast;
  const buttons = (isPast ? 0 : (hasPast ? 5 : 4) + Number(hasFilter) + Number(searches)) + (zoomButtons ? 2 : 0);
  const cramped = !isPast && free < MIN_FREE;
  const compact = !isPast && (free < buttons * size.touch + space.x6 || width < NARROW);
  // The list then leaves the column too.
  const tight = compact && free < (2 + Number(hasFilter) + Number(searches)) * size.touch;

  const goToUser = async () => {
    const position = await locate();
    if (position) focusMap({ ...position, zoom: Math.max(15, view?.zoom ?? 15) });
    else setRefusal(userLocation.get().status === 'denied' ? strings.location.denied : strings.location.unavailable);
  };

  /** Zoomed in too far, or in an empty place: the vehicles received go a little beyond the screen. */
  const showNearest = () => {
    const nearest = view && mapDriver.nearest(view.center);
    if (nearest) focusMap({ lat: nearest.lat, lon: nearest.lon, zoom: Math.min(view.zoom, NEAREST_ZOOM) });
    else onZoom(-2);
  };

  return (
    <>
      {isPast ? <PastBanner title={pastTitle} onClose={onPastClose} onHeight={setBanner} /> : null}
      <View pointerEvents="box-none" style={[styles.top, { top, left }, cramped && styles.hidden]}>
        <View pointerEvents="box-none" style={styles.grow}>
          {isPast ? null : panel === 'filter' ? (
            <FilterPanel onClose={() => setPanel(null)} maxHeight={Math.max(160, free - space.x2)} />
          ) : panel === 'layers' ? (
            <LayersPanel onClose={() => setPanel(null)} maxHeight={Math.max(160, free - space.x2)}>
              {compact ? (
                <>
                  {tight ? (
                    <LinkButton
                      label={strings.map.list}
                      onPress={() => {
                        setPanel(null);
                        router.push('/list');
                      }}
                    />
                  ) : null}
                  <SwitchRow label={strings.map.view3D} value={three !== null} onChange={onToggle3D} />
                  <LinkButton
                    label={strings.map.locate}
                    onPress={() => {
                      setPanel(null);
                      void goToUser();
                    }}
                  />
                  {hasPast ? (
                    <LinkButton
                      label={strings.map.pastOpen}
                      onPress={() => {
                        setPanel(null);
                        router.push('/past');
                      }}
                    />
                  ) : null}
                </>
              ) : null}
            </LayersPanel>
          ) : <Counter left={left} onShowNearest={showNearest} />}
          {basemapFailed ? (
            <View style={[styles.message, floating]}>
              <Txt token="label">{strings.map.basemapFailed}</Txt>
            </View>
          ) : null}
          {panel === 'layers' ? null : <TrafficNotice style={[styles.message, floating]} />}
          {three && view && view.zoom < BODIES_MIN_ZOOM ? (
            <View accessibilityLiveRegion="polite" style={[styles.message, floating]}>
              <Txt token="label">{strings.map.zoomFor3D}</Txt>
            </View>
          ) : null}
          {failed3D ? (
            <View accessibilityLiveRegion="polite" style={[styles.message, floating]}>
              <Txt token="label">{strings.map.failed3D}</Txt>
            </View>
          ) : null}
          {refusal ? (
            <View accessibilityLiveRegion="polite" style={[styles.message, floating]}>
              <Txt token="label">{refusal}</Txt>
            </View>
          ) : null}
        </View>
        <View
          onLayout={({ nativeEvent: { layout } }) => {
            const start = top + layout.y;
            const from = left + layout.x;
            mapDriver.setCover('controls', { left: from, top: start, right: from + layout.width, bottom: start + layout.height });
          }}
          style={[styles.controls, floating]}
        >
          {isPast ? null : (
            <>
              {searches ? <IconButton label={strings.search.placeholder} icon={Search} onPress={() => router.push('/search')} /> : null}
              {tight ? null : <IconButton label={strings.map.list} icon={List} onPress={() => router.push('/list')} />}
              <IconButton label={strings.map.layers} icon={Layers} active={panel === 'layers'} onPress={() => setPanel(panel === 'layers' ? null : 'layers')} />
              {hasFilter ? (
                <IconButton
                  label={strings.carriers.filterOpen}
                  icon={Funnel}
                  active={panel === 'filter' || isFiltered(picked)}
                  onPress={() => setPanel(panel === 'filter' ? null : 'filter')}
                />
              ) : null}
              {compact ? null : (
                <>
              {hasPast ? <IconButton label={strings.map.past} icon={History} onPress={() => router.push('/past')} /> : null}
              <IconButton label={strings.map.locate} icon={LocateFixed} disabled={locating} onPress={() => void goToUser()} />
                </>
              )}
            </>
          )}
          {compact || isPast ? null : <IconButton label={strings.map.view3D} text="3D" active={three !== null} disabled={loading3D} onPress={onToggle3D} />}
          {zoomButtons && !compact ? (
            <>
              <IconButton label={strings.map.zoomIn} icon={Plus} onPress={() => onZoom(1)} />
              <IconButton label={strings.map.zoomOut} icon={Minus} onPress={() => onZoom(-1)} />
            </>
          ) : null}
        </View>
      </View>
      {wide ? <View style={[styles.toggle, { top }]}>{toggle}</View> : null}
      <View pointerEvents="box-none" style={[styles.bottom, { transform: [{ translateY: -(bottom ?? 0) }] }]}>
        {canRecenter ? (
          <Pressy onPress={onRecenter} accessibilityLabel={strings.map.recenter} style={[styles.recenter, floating]}>
            <Navigation size={20} strokeWidth={1.75} color={palette.accent} />
            <Txt token="label" color="accent">
              {strings.map.recenter}
            </Txt>
          </Pressy>
        ) : null}
        <View pointerEvents="box-none" style={styles.lastRow}>
        <Pressy
          onPress={() => router.push({ pathname: '/legal/[page]', params: { page: 'sources' } })}
          accessibilityRole="link"
          accessibilityLabel={strings.map.attribution}
          hitSlop={12}
          onLayout={({ nativeEvent: { layout } }) => setStrip({ width: layout.width, height: layout.height })}
          style={[styles.attribution, { backgroundColor: palette.mapLand }]}
        >
          <Txt style={styles.attributionText} color="inkSecondary">
            {strings.map.attributionShort(known.map((carrier) => carrier.shortName).join(', '))}
          </Txt>
        </Pressy>
        {wide ? null : toggle}
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  hidden: { display: 'none' },
  top: { position: 'absolute', right: space.x3, flexDirection: 'row', alignItems: 'flex-start', gap: space.x3 },
  counter: { alignSelf: 'flex-start', maxWidth: 320 },
  counterButton: { minHeight: size.touch, paddingHorizontal: space.x3, paddingVertical: space.x1, justifyContent: 'center' },
  problem: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: space.x3, paddingVertical: space.x2 },
  nearest: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: space.x3 },
  message: { marginTop: space.x2, padding: space.x3, alignSelf: 'flex-start', maxWidth: 320 },
  controls: { overflow: 'hidden' },
  filters: { flexDirection: 'row', alignItems: 'center', gap: space.x3 },
  bottom: { position: 'absolute', bottom: space.x1, left: space.x2, right: space.x2, gap: space.x2, alignItems: 'flex-start' },
  recenter: { minHeight: size.touch, flexDirection: 'row', alignItems: 'center', gap: space.x2, paddingHorizontal: space.x3, alignSelf: 'center' },
  toggle: { position: 'absolute', left: 0 },
  lastRow: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: space.x2 },
  attribution: { flexShrink: 1, paddingHorizontal: space.x1, borderRadius: radius.sign },
  attributionText: { fontSize: 11, lineHeight: 15 },
  past: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', paddingLeft: space.x4 },
});
