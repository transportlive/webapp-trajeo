import { Slot, router, useIsFocused, usePathname, useSegments } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@/api/endpoints';
import { WALLONIA_BBOX } from '@/config';
import { MapChrome, PastFrame } from '@/features/map/MapChrome';
import { MapChoice } from '@/features/map/MapChoice';
import type { Choice } from '@/features/map/MapChoice';
import { useFilm } from '@/features/film';
import { follows, followedRouteIds } from '@/features/follows';
import { userLocation, watchLocation } from '@/features/location';
import { liveStatus, mapDriver } from '@/features/mapDriver';
import { collection, focusMap, registerCamera, scene, stopFeature } from '@/features/mapScene';
import { goBack, setMapOnTop } from '@/features/navigation';
import { wantedPoint } from '@/features/picker';
import { preferences } from '@/features/preferences';
import { setView3D, view3d } from '@/features/view3d';
import { setRadius, startZone, zoneDraft } from '@/features/zone';
import { strings } from '@/i18n';
import type { Bbox, LatLon } from '@/lib/geo';
import { bboxContains, padBbox } from '@/lib/geo';
import { formatStopName } from '@/lib/network';
import { useResource } from '@/lib/resource';
import { bboxOfView } from '@/lib/visibleArea';
import { useStore } from '@/lib/store';
import { LiveMap } from '@/map/LiveMap';
import { useMapStyle } from '@/map/mapStyle';
import type { LiveMapHandle, MapPadding, MapView } from '@/map/types';
import { EMPTY_COLLECTION } from '@/map/types';
import { edge, motion, size, space } from '@/theme/tokens';
import { signScaleFor, useLayout, usePalette, useReducedMotion, useScheme } from '@/theme/useTheme';
import { Sheet, SheetContext, SheetScroll, sheetHeights } from '@/ui/Sheet';
import type { SheetLevel } from '@/ui/Sheet';

const STOPS_MIN_ZOOM = 14;
/** Below this zoom several vehicles always share a spot: zoom in instead of asking. */
const CHOICE_MIN_ZOOM = 11.5;
/** Below this zoom there is nothing to see in 3D: go to the nearest vehicle. */
const NEAR_ZOOM = 15;
const TILT_MS = 700;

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
  const [level, setLevel] = useState<SheetLevel>('peek');
  const [view, setView] = useState<MapView | null>(null);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [following, setFollowing] = useState(false);
  const choosePoint = useCallback((point: LatLon & { name?: string }) => {
    setChoice({ kind: 'point', point });
    setLevel('half');
  }, []);
  const map = useRef<LiveMapHandle>(null);

  const available = Math.max(200, area.height - insets.top - space.x2);
  const sheetHeight = wide ? 0 : sheetHeights(available, peek)[level];
  const ready = area.height > 0;

  // The first view comes from the device store: wait for it, briefly.
  const [initialView, setInitialView] = useState<{ bbox: Bbox } | { center: { lat: number; lon: number }; zoom: number } | null>(null);
  useEffect(() => {
    void preferences.ready.then(() => setInitialView(preferences.get().lastView ?? { bbox: WALLONIA_BBOX }));
  }, []);

  const { style, failed: basemapFailed } = useMapStyle(scheme, palette);
  const current = useStore(scene, (state) => state);
  const items = useStore(follows, (state) => state.items);
  const lateOnly = useStore(preferences, (state) => state.lateOnly);
  const followedOnly = useStore(preferences, (state) => state.followedOnly);
  const showStops = useStore(preferences, (state) => state.showStops);
  const position = useStore(userLocation, (state) => state.position);
  const locationStatus = useStore(userLocation, (state) => state.status);

  const three = useStore(view3d, (state) => state.three);
  // Recorded positions are rounded to about 100 m: a bus drawn in its street would look exact.
  useEffect(() => {
    if (isPast) void setView3D(false);
  }, [isPast]);
  // The vehicles are asked for while the map is still being downloaded.
  useEffect(() => {
    if (!initialView || !ready || mapDriver.bbox) return;
    if ('bbox' in initialView) mapDriver.setView(initialView.bbox, 7);
    else mapDriver.setView(bboxOfView(initialView.center, initialView.zoom, area.width, area.height), initialView.zoom);
  }, [initialView, ready, area]);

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
    setLevel(opened ? 'half' : pathname === '/' || pathname.startsWith('/vehicle') || pathname === '/past' || pathname === '/film' ? 'peek' : 'half');
  }

  // The greeting goes away with the first thing opened.
  useEffect(() => {
    if (pathname !== '/') preferences.set({ welcomed: true });
  }, [pathname]);

  const [lastSelected, setLastSelected] = useState(current.selectedVehicle);
  if (lastSelected !== current.selectedVehicle) {
    setLastSelected(current.selectedVehicle);
    setFollowing(current.selectedVehicle !== null);
  }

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

  useEffect(() => {
    const onlyRoutes = current.onlyRouteId ? new Set([current.onlyRouteId]) : followedOnly ? followedRouteIds(items) : null;
    mapDriver.setRoutes(current.onlyRouteId ? [current.onlyRouteId] : null);
    mapDriver.setContext({
      scheme,
      palette,
      selected: current.selectedVehicle,
      focusRouteId: current.focusRouteId,
      onlyRoutes,
      lateOnly: lateOnly && !current.onlyRouteId && current.selectedVehicle === null,
    });
  }, [scheme, palette, current, followedOnly, lateOnly, items]);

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

  const cameraMs = reduced ? 0 : motion.camera;

  useEffect(() => {
    if (!initialView || !ready) return;
    registerCamera((target) => {
      if ('bbox' in target) map.current?.fitBounds(target.bbox, padding, cameraMs);
      else map.current?.moveTo({ ...target, padding, durationMs: cameraMs });
    });
    return () => registerCamera(null);
  }, [padding, cameraMs, initialView, ready]);

  const shownThree = useRef(three);
  const chasing = current.selectedVehicle !== null && following;
  useEffect(() => {
    if (shownThree.current === three) return;
    shownThree.current = three;
    const camera = map.current?.camera();
    if (!camera || chasing) return;
    const durationMs = reduced ? 0 : TILT_MS;
    if (!three) {
      map.current?.moveTo({ ...camera.center, zoom: Math.min(camera.zoom, 18), pitch: 0, bearing: 0, durationMs });
      return;
    }
    const center = (camera.zoom < NEAR_ZOOM && mapDriver.nearest(camera.center)) || camera.center;
    map.current?.moveTo({ ...center, ...three.cameraFor3D(true, camera.zoom), padding, durationMs });
  }, [three, chasing, padding, reduced]);

  const selected = current.selectedVehicle;
  useEffect(() => {
    if (selected === null || !following) return;
    if (three) return mapDriver.follow3D(selected, { padding, reducedMotion: reduced, approachMs: cameraMs });
    // The camera slides with the bus: same end, same time left, so the bus stays in the middle.
    const slide = () => {
      const motionNow = mapDriver.motionOf(selected);
      if (!motionNow) return;
      const durationMs = reduced ? 0 : motionNow.remainingMs;
      map.current?.moveTo({ ...motionNow.target, padding, durationMs, linear: true });
    };
    let phase: 'waiting' | 'approaching' | 'sliding' = 'waiting';
    let timer: ReturnType<typeof setTimeout> | undefined;
    const approach = () => {
      const from = mapDriver.motionOf(selected);
      if (!from) return;
      phase = 'approaching';
      const zoom = mapDriver.zoom < 13.5 ? 14.5 : Math.min(mapDriver.zoom, 18);
      // Flat again when the 3D view has just been left.
      map.current?.moveTo({ lat: from.lat, lon: from.lon, zoom, pitch: 0, bearing: 0, padding, durationMs: cameraMs });
      timer = setTimeout(() => {
        phase = 'sliding';
        slide();
      }, cameraMs + 50);
    };
    approach();
    // A page opened from a link comes before the first frame. A frame during the approach would cut its zoom short.
    const unsubscribe = mapDriver.onFrame(() => {
      if (phase === 'waiting') approach();
      else if (phase === 'sliding') slide();
    });
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [selected, following, padding, cameraMs, reduced, three]);

  const attach = useCallback((handle: LiveMapHandle | null) => {
    map.current = handle;
    mapDriver.attach(handle);
  }, []);

  const onViewChange = useCallback((next: MapView) => {
    setView(next);
    mapDriver.setView(next.bbox, next.zoom);
    preferences.set({ lastView: { center: next.center, zoom: next.zoom } });
  }, []);

  // Stops around the centre, loaded with a margin so that small moves reuse them.
  const [stopArea, setStopArea] = useState<Bbox | null>(null);
  const wantsStops = showStops && !isPast && current.stops === null && (view?.zoom ?? 0) >= STOPS_MIN_ZOOM;
  if (wantsStops && view && !(stopArea && bboxContains(stopArea, view.bbox))) setStopArea(padBbox(view.bbox, 0.4));
  const stops = useResource(
    wantsStops && stopArea ? `stops/${stopArea.map((value) => value.toFixed(3)).join()}` : null,
    (signal) => api.stops(stopArea!, 'station', signal),
    { staleMs: 3_600_000 },
  );
  const followedStops = useMemo(() => new Set(items.filter((item) => item.kind === 'stop').map((item) => item.id)), [items]);
  const ambientStops = useMemo(
    () =>
      wantsStops && stops.data
        ? collection(
            stops.data.items.map((stop) =>
              stopFeature({ ...stop, name: formatStopName(stop.name).stop }, followedStops.has(stop.id) ? 'followed' : 'plain'),
            ),
          )
        : EMPTY_COLLECTION,
    [wantsStops, stops.data, followedStops],
  );
  const user = useMemo(
    () =>
      position && !isPast
        ? collection([{ type: 'Feature', geometry: { type: 'Point', coordinates: [position.lon, position.lat] }, properties: {} }])
        : EMPTY_COLLECTION,
    [position, isPast],
  );
  const overlays = useMemo(
    () => ({ lines: current.lines, stops: current.stops ?? ambientStops, user }),
    [current.lines, current.stops, ambientStops, user],
  );

  // The chosen point is shown as the centre of a circle without size.
  const pointZone = useMemo(() => (choice?.kind === 'point' ? { center: choice.point, radiusMeters: 0, editable: false } : null), [choice]);
  const moveZone = ({ lat, lon }: LatLon) => {
    const { radiusMeters, savedId } = zoneDraft.get();
    startZone({ lat, lon }, radiusMeters, savedId);
  };

  const visibleCount = useStore(liveStatus, (state) => state.visible);

  const openVehicle = (handle: number) => {
    setChoice(null);
    const target = { pathname: '/vehicle/[handle]' as const, params: { handle: String(handle) } };
    if (pathname.startsWith('/vehicle/')) router.replace(target);
    else router.push(target);
  };

  const content = (
    <>
      {choice ? <MapChoice choice={choice} onClose={() => setChoice(null)} onVehicle={openVehicle} /> : null}
      {/* Kept mounted: it holds the history of the sheet. */}
      <View style={choice ? styles.hidden : null}>
        <Slot />
      </View>
    </>
  );

  return (
    <SheetContext value={{ level, setLevel, panel: wide, setPeek, choosePoint }}>
      <View
        style={[styles.fill, wide && styles.row, { backgroundColor: palette.mapLand }]}
        onLayout={({ nativeEvent: { layout } }) => {
          // Hidden behind another page, the browser reports a size of zero: keep the map and the sheet.
          if (layout.height > 0) setArea({ width: layout.width, height: layout.height });
        }}
      >
        {wide ? (
          <View style={[styles.panel, { backgroundColor: palette.raised, borderColor: palette.lineSubtle }]}>
            <SheetScroll
              resetKey={pathname}
              contentStyle={{ paddingHorizontal: edge, paddingTop: insets.top + space.x4, paddingBottom: space.x6 }}
            >
              {content}
            </SheetScroll>
          </View>
        ) : null}
        <View
          style={styles.fill}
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
              initialView={initialView}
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
                const known = press.vehicles.filter((handle) => mapDriver.positionOf(handle));
                if (known.length > 1 && (view?.zoom ?? 0) < CHOICE_MIN_ZOOM) {
                  map.current?.moveTo({ lat: press.lat, lon: press.lon, zoom: (view?.zoom ?? 8) + 2.5, durationMs: cameraMs });
                } else if (known.length > 1) {
                  setChoice({ kind: 'vehicles', handles: known.slice(0, 12) });
                  setLevel('half');
                } else if (known.length === 1) {
                  openVehicle(known[0]);
                } else if (press.stopId) {
                  const target = { pathname: '/stop/[stopId]' as const, params: { stopId: press.stopId } };
                  if (pathname.startsWith('/stop/')) router.replace(target);
                  else router.push(target);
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
            bottom={level === 'full' ? null : sheetHeight}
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
            level={level}
            onLevel={setLevel}
            resetKey={pathname}
            onDismiss={
              choice ? () => setChoice(null) : pathname === '/' || isPast ? undefined : () => router.dismissTo('/')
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
  fill: { flex: 1 },
  row: { flexDirection: 'row' },
  hidden: { display: 'none' },
  panel: { width: size.panel, borderRightWidth: StyleSheet.hairlineWidth },
});
