import { router } from 'expo-router';
import { History, Layers, List, LocateFixed, Minus, Navigation, Plus, X } from '@/ui/icons';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { connectivity } from '@/api/client';
import { useFeedMode } from '@/features/config';
import { locate, userLocation } from '@/features/location';
import { liveStatus, mapDriver } from '@/features/mapDriver';
import { focusMap } from '@/features/mapScene';
import { pastState } from '@/features/past';
import { preferences } from '@/features/preferences';
import { view3d } from '@/features/view3d';
import { strings } from '@/i18n';
import { useServiceNow } from '@/lib/clock';
import { useStore } from '@/lib/store';
import { formatAge, formatClock, formatDay } from '@/lib/time';
import type { MapView } from '@/map/types';
import { radius, size, space } from '@/theme/tokens';
import { useLayout, usePalette, useScheme, useScreenReader } from '@/theme/useTheme';
import { IconButton, LinkButton } from '@/ui/Button';
import { Pressy } from '@/ui/Pressy';
import { SwitchRow } from '@/ui/Rows';
import { Txt } from '@/ui/Txt';

/** The feed is late as a whole beyond this age. */
const FEED_STALE_SECONDS = 120;
/** A phone at 200 % in a browser: the card and a full column would hide the map. */
const NARROW = 300;
/** Under this height the map is only a strip above the sheet: nothing floats on it but its sources. */
const MIN_FREE = 140;
const REFUSAL_MS = 10_000;
/** The bodies appear from this zoom. */
const BODIES_MIN_ZOOM = 15.8;

function useFloating() {
  const palette = usePalette();
  const dark = useScheme() === 'dark';
  return {
    backgroundColor: palette.raised,
    borderRadius: radius.control,
    borderWidth: dark ? 1 : 0,
    borderColor: palette.lineSubtle,
    ...(dark ? null : { boxShadow: '0 2px 8px rgba(10,16,18,0.18)' }),
  };
}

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

function Counter() {
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const floating = useFloating();
  const now = useServiceNow(5_000);
  const { state, feedTime, visible, hasFrame } = useStore(liveStatus, (status) => status);
  const offline = useStore(connectivity, (status) => status.offline);
  const lateOnly = useStore(preferences, (prefs) => prefs.lateOnly);
  const followedOnly = useStore(preferences, (prefs) => prefs.followedOnly);
  const mode = useFeedMode();
  const filtered = lateOnly || followedOnly;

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
      : age > FEED_STALE_SECONDS
        ? strings.errors.feedStale(formatClock(feedTime))
        : null;

  return (
    <View
      onLayout={({ nativeEvent: { layout } }) => {
        const top = insets.top + space.x2;
        mapDriver.setCover('card', { left: space.x3, top, right: space.x3 + layout.width, bottom: top + layout.height });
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
      {problem ? (
        <View accessibilityLiveRegion="polite" style={[styles.problem, { borderTopColor: palette.lineSubtle }]}>
          <Txt token="meta" color="late">
            {problem}
          </Txt>
        </View>
      ) : null}
      {filtered ? (
        <View style={[styles.problem, { borderTopColor: palette.lineSubtle }]}>
          <LinkButton label={strings.common.showAll} onPress={() => preferences.set({ lateOnly: false, followedOnly: false })} />
        </View>
      ) : null}
    </View>
  );
}

/** On a tight map the panel also holds the controls that left the column. */
function LayersPanel({ onClose, maxHeight, children }: { onClose: () => void; maxHeight: number; children?: React.ReactNode }) {
  const floating = useFloating();
  const { lateOnly, followedOnly, showStops } = useStore(preferences, (state) => state);
  return (
    <View style={[styles.layers, floating, { maxHeight }]}>
      <ScrollView>
      <View style={styles.layersHeader}>
        <Txt token="heading" heading style={styles.grow}>
          {strings.map.layers}
        </Txt>
        <IconButton label={strings.common.close} icon={X} onPress={onClose} />
      </View>
      {children}
      <SwitchRow label={strings.map.lateOnly} value={lateOnly} onChange={(value) => preferences.set({ lateOnly: value })} />
      <SwitchRow label={strings.map.followedOnly} value={followedOnly} onChange={(value) => preferences.set({ followedOnly: value })} />
      <SwitchRow label={strings.map.stops} value={showStops} onChange={(value) => preferences.set({ showStops: value })} />
      <LinkButton
        label={strings.map.allAlerts}
        onPress={() => {
          onClose();
          router.push('/alerts');
        }}
      />
      </ScrollView>
    </View>
  );
}

/** Everything that floats above the map. */
export function MapChrome({ view, mapHeight, isPast, hasPast, pastTitle, onPastClose, basemapFailed, bottom, canRecenter, onRecenter, onToggle3D, onZoom }: {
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
  canRecenter: boolean;
  onRecenter: () => void;
  onToggle3D: () => void;
  onZoom: (delta: number) => void;
}) {
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const floating = useFloating();
  const { wide, width } = useLayout();
  const [layersOpen, setLayersOpen] = useState(false);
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
  if (bottom === null && !wide) return null;

  const top = isPast ? banner + space.x2 : insets.top + space.x2;
  const free = mapHeight - (bottom ?? 0) - top;
  const buttons = (isPast ? 0 : hasPast ? 5 : 4) + (zoomButtons ? 2 : 0);
  const cramped = !isPast && free < MIN_FREE;
  const compact = !isPast && (free < buttons * size.touch + space.x6 || width < NARROW);

  const goToUser = async () => {
    const position = await locate();
    if (position) focusMap({ ...position, zoom: Math.max(15, view?.zoom ?? 15) });
    else setRefusal(userLocation.get().status === 'denied' ? strings.location.denied : strings.location.unavailable);
  };

  return (
    <>
      {isPast ? <PastBanner title={pastTitle} onClose={onPastClose} onHeight={setBanner} /> : null}
      <View pointerEvents="box-none" style={[styles.top, { top }, cramped && styles.hidden]}>
        <View pointerEvents="box-none" style={styles.grow}>
          {isPast ? null : layersOpen ? (
            <LayersPanel onClose={() => setLayersOpen(false)} maxHeight={Math.max(160, free - space.x2)}>
              {compact ? (
                <>
                  <SwitchRow label={strings.map.view3D} value={three !== null} onChange={onToggle3D} />
                  <LinkButton
                    label={strings.map.locate}
                    onPress={() => {
                      setLayersOpen(false);
                      void goToUser();
                    }}
                  />
                  {hasPast ? (
                    <LinkButton
                      label={strings.map.pastOpen}
                      onPress={() => {
                        setLayersOpen(false);
                        router.push('/past');
                      }}
                    />
                  ) : null}
                </>
              ) : null}
            </LayersPanel>
          ) : <Counter />}
          {basemapFailed ? (
            <View style={[styles.message, floating]}>
              <Txt token="label">{strings.map.basemapFailed}</Txt>
            </View>
          ) : null}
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
            const left = space.x3 + layout.x;
            mapDriver.setCover('controls', { left, top: start, right: left + layout.width, bottom: start + layout.height });
          }}
          style={[styles.controls, floating]}
        >
          {isPast ? null : (
            <>
              <IconButton label={strings.map.list} icon={List} onPress={() => router.push('/list')} />
              <IconButton label={strings.map.layers} icon={Layers} active={layersOpen} onPress={() => setLayersOpen(!layersOpen)} />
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
      <View pointerEvents="box-none" style={[styles.bottom, { bottom: (bottom ?? 0) + space.x1 }]}>
        {canRecenter ? (
          <Pressy onPress={onRecenter} accessibilityLabel={strings.map.recenter} style={[styles.recenter, floating]}>
            <Navigation size={20} strokeWidth={1.75} color={palette.accent} />
            <Txt token="label" color="accent">
              {strings.map.recenter}
            </Txt>
          </Pressy>
        ) : null}
        <Pressy
          onPress={() => router.push({ pathname: '/legal/[page]', params: { page: 'sources' } })}
          accessibilityRole="link"
          accessibilityLabel={strings.map.attribution}
          hitSlop={12}
          onLayout={({ nativeEvent: { layout } }) => setStrip({ width: layout.width, height: layout.height })}
          style={[styles.attribution, { backgroundColor: palette.mapLand }]}
        >
          <Txt style={styles.attributionText} color="inkSecondary">
            {strings.map.attributionShort}
          </Txt>
        </Pressy>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  hidden: { display: 'none' },
  top: { position: 'absolute', left: space.x3, right: space.x3, flexDirection: 'row', alignItems: 'flex-start', gap: space.x3 },
  counter: { alignSelf: 'flex-start', maxWidth: 320 },
  counterButton: { minHeight: size.touch, paddingHorizontal: space.x3, paddingVertical: space.x1, justifyContent: 'center' },
  problem: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: space.x3, paddingVertical: space.x2 },
  message: { marginTop: space.x2, padding: space.x3, alignSelf: 'flex-start', maxWidth: 320 },
  controls: { overflow: 'hidden' },
  layers: { maxWidth: 340, paddingHorizontal: space.x4, paddingBottom: space.x2 },
  layersHeader: { flexDirection: 'row', alignItems: 'center' },
  bottom: { position: 'absolute', left: space.x2, right: space.x2, gap: space.x2, alignItems: 'flex-start' },
  recenter: { minHeight: size.touch, flexDirection: 'row', alignItems: 'center', gap: space.x2, paddingHorizontal: space.x3, alignSelf: 'center' },
  attribution: { paddingHorizontal: space.x1, borderRadius: radius.sign },
  attributionText: { fontSize: 11, lineHeight: 15 },
  past: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', paddingLeft: space.x4 },
});
