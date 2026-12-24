import { Slot, router, useIsFocused, usePathname, useSegments } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import type { ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RequestsPaused } from '@/api/resource';
import { MapChrome, PastFrame } from '@/features/map/MapChrome';
import { MapChoice } from '@/features/map/MapChoice';
import type { Choice } from '@/features/map/MapChoice';
import { pressTarget } from '@/features/map/pressTarget';
import { useAmbientStops } from '@/features/map/useAmbientStops';
import { useInitialView } from '@/features/map/useInitialView';
import { useMapCamera } from '@/features/map/useMapCamera';
import { usePanel } from '@/features/map/usePanel';
import { useVehicleFilter } from '@/features/map/useVehicleFilter';
import { openDetour } from '@/features/detours/DetourRow';
import { withFeatures } from '@/features/detours/overlay';
import { useDetourOverlay } from '@/features/detours/useDetours';
import { useFilm } from '@/features/film';
import { userLocation, watchLocation } from '@/features/location';
import { liveStatus, mapDriver } from '@/features/mapDriver';
import { collection, focusMap, scene } from '@/features/mapScene';
import { goBack, setMapOnTop } from '@/features/navigation';
import { usePaceWatch } from '@/features/pace';
import { wantedPoint } from '@/features/picker';
import { preferences } from '@/features/preferences';
import { useTraffic } from '@/features/traffic/state';
import { setView3D, view3d } from '@/features/view3d';
import { setRadius, startZone, zoneDraft } from '@/features/zone';
import { strings } from '@/i18n';
import type { LatLon } from '@/lib/geo';
import { useStore } from '@/lib/store';
import { LiveMap } from '@/map/LiveMap';
import { useMapStyle } from '@/map/mapStyle';
import type { LiveMapHandle, MapPadding, MapView } from '@/map/types';
import { EMPTY_COLLECTION } from '@/map/types';
import { edge, motion, size, space } from '@/theme/tokens';
import { signScaleFor, useLayout, usePalette, useReducedMotion, useScheme } from '@/theme/useTheme';
import { Sheet, SheetContext, SheetScroll, sheetHeights } from '@/ui/Sheet';
import type { SheetLevel } from '@/ui/Sheet';

/** Pages that go with the map leave it most of the screen. */
const openingLevel = (pathname: string): SheetLevel =>
  pathname === '/' || pathname.startsWith('/vehicle') || pathname === '/past' || pathname === '/film' ? 'peek' : 'half';

/** The sheet of a phone is a spring: this is when it has settled. */
const SHEET_SLIDE_MS = 300;

export default function MapLayout() {
  const palette = usePalette();
  const scheme = useScheme();
  const insets = useSafeAreaInsets();
  const { wide, fontScale } = useLayout();
  const reduced = useReducedMotion();
  const pathname = usePathname();
  const segments = useSegments();
  const tabFocused = useIsFocused();
  const visible = tabFocused && segments[0] === '(tabs)';
  const film = useFilm();
  const isFilm = pathname === '/film' && (film === 'all' || film === null);
  // Without a player, these pages only explain it: the map stays live.
  const isPast = (pathname === '/past' && film !== 'none') || isFilm;
  const placingZone = pathname === '/zone';

  const [area, setArea] = useState({ width: 0, height: 0 });
  const [peek, setPeek] = useState(180);
  const [level, setLevel] = useState<SheetLevel>(() => openingLevel(pathname));
  const [view, setView] = useState<MapView | null>(null);
  const [choice, setChoice] = useState<Choice | null>(null);
  const slideMs = reduced ? 0 : wide ? motion.swap : SHEET_SLIDE_MS;
  const { collapsed, gone, setCollapsed, setOpened } = usePanel(pathname !== '/', slideMs);
  const openChoice = useCallback((next: Choice) => {
    setChoice(next);
    setOpened(true);
    setLevel('half');
  }, [setOpened]);
  const choosePoint = useCallback((point: LatLon & { name?: string }) => openChoice({ kind: 'point', point }), [openChoice]);
  const closeChoice = () => {
    setChoice(null);
    setOpened(pathname !== '/');
  };
  const changeLevel = useCallback((next: SheetLevel) => {
    // Another height is not a new choice: a page opened over the bare map still gives it back.
    if (collapsed !== (next === 'hidden')) setCollapsed(!collapsed);
    if (next !== 'hidden') setLevel(next);
  }, [collapsed, setCollapsed]);
  const shownLevel = collapsed ? 'hidden' : level;
  const slide = useSharedValue(collapsed ? -size.panel : 0);
  useEffect(() => {
    slide.set(withTiming(collapsed ? -size.panel : 0, { duration: slideMs }));
  }, [collapsed, slide, slideMs]);
  const sliding = useAnimatedStyle(() => ({ transform: [{ translateX: slide.get() }] }));
  const map = useRef<LiveMapHandle>(null);

  const available = Math.max(200, area.height - insets.top - space.x2);
  const sheetHeight = wide ? 0 : sheetHeights(available, peek)[shownLevel];
  const ready = area.height > 0;

  const initialView = useInitialView(area);

  const { style, failed: basemapFailed } = useMapStyle(scheme, palette);
  const current = useStore(scene, (state) => state);
  const showStops = useStore(preferences, (state) => state.showStops);
  const position = useStore(userLocation, (state) => state.position);
  const locationStatus = useStore(userLocation, (state) => state.status);

  const three = useStore(view3d, (state) => state.three);
  // Recorded positions are rounded to about 100 m: a bus drawn in its street would look exact.
  useEffect(() => {
    if (isPast) void setView3D(false);
  }, [isPast]);
  // A place chosen on another page opens here, once the page is back.
  const wanted = useStore(wantedPoint, (state) => state.point);
  useEffect(() => {
    if (!wanted || pathname !== '/') return;
    wantedPoint.set({ point: null });
    if (wanted.name) focusMap({ lat: wanted.lat, lon: wanted.lon, zoom: 16 });
  }, [wanted, pathname]);

  // Closing a choice when the page changes keeps one content in the sheet.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    const opened = pathname === '/' ? wanted : null;
    setChoice(opened && { kind: 'point', point: opened });
    setLevel(opened ? 'half' : openingLevel(pathname));
    setOpened(opened !== null || pathname !== '/');
  }

  // The greeting goes away with the first thing opened.
  useEffect(() => {
    if (pathname !== '/') preferences.set({ welcomed: true });
  }, [pathname]);

  usePaceWatch(visible);
  useEffect(() => {
    mapDriver.setVisible(visible);
    setMapOnTop(visible);
    return () => {
      mapDriver.setVisible(false);
      setMapOnTop(false);
    };
  }, [visible]);

  useEffect(() => {
    if (visible && locationStatus === 'granted') return watchLocation();
  }, [visible, locationStatus]);

  useEffect(() => mapDriver.setAnimated(!reduced), [reduced]);

  useVehicleFilter(scheme, palette);

  const padding = useMemo<MapPadding>(
    () => ({ top: insets.top + 72, right: 72, bottom: sheetHeight + space.x5, left: space.x5 }),
    [insets.top, sheetHeight],
  );
  useEffect(() => {
    mapDriver.setCover(
      'sheet',
      sheetHeight > 0 ? { left: 0, right: area.width, top: area.height - sheetHeight, bottom: area.height } : null,
    );
  }, [sheetHeight, area]);

  const selected = current.selectedVehicle;
  const { following, setFollowing, cameraMs } = useMapCamera({ map, ready: initialView !== null && ready, selected, three, padding, reduced });

  const attach = useCallback((handle: LiveMapHandle | null) => {
    map.current = handle;
    mapDriver.attach(handle);
  }, []);

  const onViewChange = useCallback((next: MapView) => {
    setView(next);
    mapDriver.setView(next.bbox, next.zoom);
    preferences.set({ lastView: { center: next.center, zoom: next.zoom } });
  }, []);

  const ambientStops = useAmbientStops(view, showStops && !isPast && current.stops === null);
  const traffic = useTraffic(view, visible && !isPast);
  const user = useMemo(
    () =>
      position && !isPast
        ? collection([{ type: 'Feature', geometry: { type: 'Point', coordinates: [position.lon, position.lat] }, properties: {} }])
        : EMPTY_COLLECTION,
    [position, isPast],
  );
  const detours = useDetourOverlay(view, current, isPast);
  const overlays = useMemo(
    () => ({ lines: withFeatures(current.lines, detours.lines), stops: withFeatures(current.stops ?? ambientStops, detours.stops), user, traffic }),
    [current.lines, current.stops, ambientStops, detours, user, traffic],
  );

  // The chosen point is shown as the centre of a circle without size.
  const pointZone = useMemo(() => (choice?.kind === 'point' ? { center: choice.point, radiusMeters: 0, editable: false } : null), [choice]);
  const moveZone = ({ lat, lon }: LatLon) => {
    const { radiusMeters, savedId } = zoneDraft.get();
    startZone({ lat, lon }, radiusMeters, savedId);
  };

  const zoom = view?.zoom ?? 0;
  const visibleCount = useStore(liveStatus, (state) => state.visible);

  const openVehicle = (handle: number) => {
    setChoice(null);
    // The page may be there already, put away.
    setOpened(true);
    const target = { pathname: '/vehicle/[handle]' as const, params: { handle: String(handle) } };
    if (pathname.startsWith('/vehicle/')) router.replace(target);
    else router.push(target);
  };
  const openStop = (stopId: string) => {
    setOpened(true);
    const target = { pathname: '/stop/[stopId]' as const, params: { stopId } };
    if (pathname.startsWith('/stop/')) router.replace(target);
    else router.push(target);
  };

  const content = (
    <RequestsPaused value={gone}>
      {choice ? <MapChoice choice={choice} onClose={closeChoice} onVehicle={openVehicle} /> : null}
      {/* Kept mounted: it holds the history of the sheet. */}
      <View style={choice ? styles.hidden : null}>
        <Slot />
      </View>
    </RequestsPaused>
  );

  return (
    <SheetContext value={{ level: shownLevel, setLevel: changeLevel, panel: wide, setPeek, choosePoint }}>
      <View
        style={[styles.fill, { backgroundColor: palette.mapLand }]}
        onLayout={({ nativeEvent: { layout } }) => {
          // Hidden behind another page, the browser reports a size of zero: keep the map and the sheet.
          if (layout.height > 0) setArea({ width: layout.width, height: layout.height });
        }}
      >
        {wide ? (
          <Animated.View style={[styles.panel, { backgroundColor: palette.raised, borderColor: palette.lineSubtle }, sliding]}>
            <SheetScroll
              resetKey={pathname}
              gone={gone}
              contentStyle={{ paddingHorizontal: edge, paddingTop: insets.top + space.x4, paddingBottom: space.x6 }}
            >
              {content}
            </SheetScroll>
          </Animated.View>
        ) : null}
        <View
          // The map is resized once, under the panel that slides.
          style={[styles.fill, wide && !collapsed && styles.besidePanel]}
          onLayout={({ nativeEvent: { layout } }) => {
            if (layout.height > 0) mapDriver.setSize(layout.width, layout.height);
          }}
        >
          {initialView && ready ? (
            <LiveMap
              ref={attach}
              mapStyle={style}
              palette={palette}
              scheme={scheme}
              three={three}
              zone={pointZone ?? current.zone}
              initialView={'bbox' in initialView ? { ...initialView, padding } : initialView}
              overlays={overlays}
              signScale={signScaleFor(fontScale)}
              accessibilityLabel={strings.map.label(visibleCount)}
              onViewChange={onViewChange}
              onUserMove={() => setFollowing(false)}
              onCameraStep={() => mapDriver.cameraMoved()}
              onZoneDrag={(meters, done) => setRadius(meters, !done)}
              onLongPress={(point) => {
                if (isPast) return;
                if (placingZone) moveZone(point);
                else choosePoint(point);
              }}
              onPress={(press) => {
                if (isPast) return;
                if (placingZone) {
                  moveZone(press);
                  return;
                }
                const target = pressTarget(press, zoom);
                if (target?.kind === 'zoom') {
                  map.current?.moveTo({ lat: press.lat, lon: press.lon, zoom: zoom + 2.5, durationMs: cameraMs });
                } else if (target?.kind === 'vehicles' || target?.kind === 'traffic') {
                  openChoice(target);
                } else if (target?.kind === 'vehicle') {
                  openVehicle(target.handle);
                } else if (target?.kind === 'stop') {
                  openStop(target.stopId);
                } else if (target?.kind === 'detour' && target.id !== current.detourId) {
                  openDetour(target.id);
                }
              }}
            />
          ) : null}
          {isPast ? <PastFrame /> : null}
          <MapChrome
            view={view}
            mapHeight={area.height}
            isPast={isPast}
            hasPast={film !== null && film !== 'none'}
            pastTitle={isFilm ? strings.zone.filmTitle : strings.past.title}
            onPastClose={() => (isFilm ? goBack('/zone') : router.dismissTo('/'))}
            basemapFailed={basemapFailed}
            bottom={shownLevel === 'full' ? null : sheetHeight}
            collapsed={collapsed}
            onTogglePanel={() => setCollapsed(!collapsed)}
            canRecenter={selected !== null && !following}
            onRecenter={() => setFollowing(true)}
            onToggle3D={() => void setView3D(!three)}
            onZoom={(delta) => map.current?.zoomBy(delta)}
          />
        </View>
        {wide || !ready ? null : (
          <Sheet
            available={available}
            peek={peek}
            level={shownLevel}
            onLevel={changeLevel}
            resetKey={pathname}
            gone={gone}
            onDismiss={
              choice ? closeChoice : pathname === '/' || isPast ? undefined : () => router.dismissTo('/')
            }
          >
            {content}
          </Sheet>
        )}
      </View>
    </SheetContext>
  );
}

const styles = StyleSheet.create({
  // A browser scrolls what is only hidden, to reach a focused button of the sheet that is below the screen.
  fill: { flex: 1, overflow: Platform.OS === 'web' ? ('clip' as ViewStyle['overflow']) : 'hidden' },
  hidden: { display: 'none' },
  besidePanel: { marginLeft: size.panel },
  panel: { position: 'absolute', zIndex: 1, top: 0, bottom: 0, left: 0, width: size.panel, borderRightWidth: StyleSheet.hairlineWidth },
});
