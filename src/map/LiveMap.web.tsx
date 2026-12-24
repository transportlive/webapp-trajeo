import 'maplibre-gl/dist/maplibre-gl.css';
import type { FeatureCollection } from 'geojson';
import type { GeoJSONSource, Map as WebMap, MapMouseEvent, MapTouchEvent, StyleSpecification } from 'maplibre-gl';
import { Asset } from 'expo-asset';
import { useEffect, useImperativeHandle, useRef } from 'react';
import { strings } from '@/i18n';
import { distanceMeters } from '@/lib/geo';
import { DETOUR_LAYERS, SOURCES, STOP_LAYERS, VEHICLE_LAYERS, buildLayers } from './layers';
import { PICTURE_RATIO, webPictures } from './pictures.web';
import { SPRITE_RATIO, drawSprites } from './sprites';
import { loadLibrary } from './library.web';
import { TRAFFIC_LAYERS, touchedSections } from './traffic';
import type { LiveMapProps, MapCamera } from './types';
import { EMPTY_COLLECTION, HIT_RADIUS, MAX_ZOOM, MAX_ZOOM_3D } from './types';
import { distanceToEdge, zoneFeatures } from './zone';

const LONG_PRESS_MS = 550;
const EDGE_RADIUS = 22;
const RETRY_MS = 5_000;

interface LiveState {
  props: LiveMapProps;
  vehicles: FeatureCollection;
  vehicles3D: FeatureCollection;
}

type StyleInputs = Pick<LiveMapProps, 'mapStyle' | 'palette' | 'signScale' | 'three' | 'overlays' | 'zone'>;

/** App sources and layers are part of the style, so a theme change keeps them in order. */
function composeStyle({ props, vehicles, vehicles3D }: LiveState): StyleSpecification {
  const { mapStyle, palette, scheme, signScale, overlays, zone, three } = props;
  const layers = buildLayers(palette, signScale);
  const source = (data: FeatureCollection, options: object = { buffer: 64 }) => ({ type: 'geojson' as const, data, ...options });
  const sign = layers.vehicles.find((layer) => layer.id === 'vehicle-sign')!;
  const bodies = three?.buildLayers3D(palette, scheme, sign);
  return {
    ...mapStyle,
    ...(three ? { light: three.light3D(scheme) } : null),
    sources: {
      ...mapStyle.sources,
      [SOURCES.zone]: source(zoneFeatures(zone)),
      [SOURCES.traffic]: source(overlays.traffic),
      [SOURCES.lines]: source(overlays.lines),
      [SOURCES.stops]: source(overlays.stops),
      [SOURCES.user]: source(overlays.user),
      [SOURCES.vehicles]: source(vehicles),
      ...(three ? { [three.SOURCE_3D]: source(vehicles3D, three.SOURCE_3D_OPTIONS) } : null),
    },
    layers: insertOverlays(
      three && bodies ? three.insertLayers3D(mapStyle.layers, bodies, scheme) : mapStyle.layers,
      [...layers.zone, ...layers.traffic, ...layers.lines],
      bodies?.ground[0]?.id,
    ).concat(
      layers.stops,
      layers.user,
      three && bodies ? [...three.fadeFlatLayers(layers.vehicles), ...bodies.signs] : layers.vehicles,
    ),
  } as StyleSpecification;
}

/** Lines lie on the ground: under the bodies in 3D, over the whole base map in 2D. */
function insertOverlays<T extends { id: string }>(base: T[], overlays: T[], before: string | undefined): T[] {
  const at = before ? base.findIndex((layer) => layer.id === before) : -1;
  return at < 0 ? [...base, ...overlays] : [...base.slice(0, at), ...overlays, ...base.slice(at)];
}

/** The picture takes a moment to arrive: an empty one of the same size holds its place. */
async function addPicture(target: WebMap, id: string) {
  const asset = Asset.fromModule(webPictures[id]);
  const width = asset.width!;
  const height = asset.height!;
  target.addImage(id, { width, height, data: new Uint8Array(width * height * 4) }, { pixelRatio: PICTURE_RATIO });
  const picture = new Image();
  picture.src = asset.uri;
  try {
    await picture.decode();
  } catch {
    return; // The sign below still says everything.
  }
  if (target.style && target.hasImage(id)) target.updateImage(id, picture);
}

function cameraOf(target: WebMap): MapCamera {
  const bounds = target.getBounds();
  const center = target.getCenter();
  return {
    bbox: [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()],
    center: { lat: center.lat, lon: center.lng },
    zoom: target.getZoom(),
    bearing: target.getBearing(),
    pitch: target.getPitch(),
    height: target.getContainer().clientHeight,
    anchor: target.project(center),
  };
}

/** Two fingers or the right button turn and tilt the map, in 3D only. */
function allowTurning(target: WebMap, on: boolean) {
  for (const handler of [target.dragRotate, target.touchPitch]) {
    if (on) handler.enable();
    else handler.disable();
  }
  for (const handler of [target.touchZoomRotate, target.keyboard]) {
    if (on) handler.enableRotation();
    else handler.disableRotation();
  }
}

export function LiveMap(props: LiveMapProps) {
  const { mapStyle, palette, signScale, overlays, zone, three, accessibilityLabel, ref } = props;
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<WebMap | null>(null);
  const live = useRef<LiveState>({ props, vehicles: EMPTY_COLLECTION, vehicles3D: EMPTY_COLLECTION });
  /** Camera move asked before the library was loaded, when a link opens a stop or a line. */
  const waiting = useRef<(() => void) | null>(null);
  const applied = useRef<StyleInputs | null>(null);

  useEffect(() => {
    live.current.props = props;
  });

  const setData = (id: string, data: FeatureCollection) => {
    (map.current?.getSource(id) as GeoJSONSource | undefined)?.setData(data);
  };

  const whenCreated = (move: (target: WebMap) => void) => {
    if (map.current) move(map.current);
    else waiting.current = () => map.current && move(map.current);
  };

  useImperativeHandle(ref, () => ({
    setVehicles: (data) => {
      live.current.vehicles = data;
      setData(SOURCES.vehicles, data);
    },
    setVehicles3D: (data) => {
      live.current.vehicles3D = data;
      if (live.current.props.three) setData(live.current.props.three.SOURCE_3D, data);
    },
    camera: () => map.current && cameraOf(map.current),
    jumpTo: ({ center, bearing, pitch, zoom }, padding) => {
      map.current?.jumpTo({ center: [center.lon, center.lat], bearing, pitch, zoom, padding });
    },
    moveTo: ({ lat, lon, zoom, padding, durationMs, linear, pitch, bearing }) => {
      whenCreated((target) =>
        target.easeTo({
          center: [lon, lat],
          duration: durationMs,
          essential: true,
          ...(linear ? { easing: (t: number) => t } : null),
          ...(zoom === undefined ? null : { zoom }),
          ...(pitch === undefined ? null : { pitch }),
          ...(bearing === undefined ? null : { bearing }),
          ...(padding ? { padding } : null),
        }),
      );
    },
    fitBounds: (bbox, padding, durationMs) => {
      whenCreated((target) => {
        const { width, height } = target.getContainer().getBoundingClientRect();
        const fits = padding.left + padding.right < width - 40 && padding.top + padding.bottom < height - 40;
        const wanted = fits ? padding : { top: 0, right: 0, bottom: 0, left: 0 };
        // The map keeps the padding of the last move and adds it to this one: ask for the difference.
        const kept = target.getPadding();
        const extra = {
          top: wanted.top - (kept.top ?? 0),
          right: wanted.right - (kept.right ?? 0),
          bottom: wanted.bottom - (kept.bottom ?? 0),
          left: wanted.left - (kept.left ?? 0),
        };
        target.fitBounds(bbox, { padding: extra, duration: durationMs, maxZoom: 16, essential: true });
      });
    },
    zoomBy: (delta) => {
      const target = map.current;
      target?.easeTo({ zoom: target.getZoom() + delta, duration: 200 });
    },
  }), []);

  useEffect(() => {
    let disposed = false;
    let created: WebMap | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let pressTimer: ReturnType<typeof setTimeout> | undefined;
    const open = () =>
      loadLibrary().then(start, () => {
        // The network was gone: the rest of the app works, and the map comes when it can.
        if (!disposed) retry = setTimeout(open, RETRY_MS);
      });
    const start = (maplibre: Awaited<ReturnType<typeof loadLibrary>>) => {
      if (disposed || !container.current) return;
      const { props: current } = live.current;
      const { initialView } = current;
      created = new maplibre.Map({
        container: container.current,
        style: composeStyle(live.current),
        attributionControl: false,
        locale: { 'Map.Title': strings.tabs.map },
        dragRotate: false,
        touchPitch: false,
        // On sharp screens the pixels are small enough without it.
        canvasContextAttributes: { antialias: window.devicePixelRatio < 2 },
        minZoom: 5.5,
        maxZoom: current.three ? MAX_ZOOM_3D : MAX_ZOOM,
        ...('bbox' in initialView
          ? { bounds: initialView.bbox, fitBoundsOptions: { padding: initialView.padding ?? 8 } }
          : { center: [initialView.center.lon, initialView.center.lat] as [number, number], zoom: initialView.zoom }),
      });
      const target = created;
      map.current = target;
      applied.current = current;
      allowTurning(target, Boolean(current.three));

      const sprites = drawSprites();
      target.on('styleimagemissing', ({ id }) => {
        const sprite = sprites[id];
        if (sprite && !target.hasImage(id)) target.addImage(id, sprite, { sdf: true, pixelRatio: SPRITE_RATIO });
        if (id in webPictures && !target.hasImage(id)) void addPicture(target, id);
      });

      const reportView = () => {
        const { bbox, center, zoom } = cameraOf(target);
        live.current.props.onViewChange({ bbox, center, zoom });
      };
      target.on('moveend', reportView);
      void target.once('load', reportView);
      waiting.current?.();
      waiting.current = null;
      target.on('movestart', (event) => {
        if (event.originalEvent) live.current.props.onUserMove();
      });
      target.on('move', () => {
        if (live.current.props.three) live.current.props.onCameraStep();
      });
      // The camera that follows a bus in 3D moves at every image, which would undo the gesture.
      const leaveChase = () => {
        if (live.current.props.three) live.current.props.onUserMove();
      };
      target.on('mousedown', leaveChase);
      target.on('touchstart', leaveChase);
      target.on('wheel', leaveChase);

      let longPressed = false;
      let resizing = false;
      const onEdge = ({ lngLat: { lat, lng }, point }: MapMouseEvent | MapTouchEvent) => {
        const { zone: circle } = live.current.props;
        if (!circle?.editable) return false;
        const center = target.project([circle.center.lon, circle.center.lat]);
        const pixels = Math.hypot(point.x - center.x, point.y - center.y);
        const meters = distanceMeters(circle.center.lat, circle.center.lon, lat, lng);
        return pixels > 0 && distanceToEdge(circle, { lat, lon: lng }) * (pixels / Math.max(1, meters)) < EDGE_RADIUS;
      };
      const resize = ({ lngLat }: MapMouseEvent | MapTouchEvent, done: boolean) => {
        const { zone: circle, onZoneDrag } = live.current.props;
        if (circle) onZoneDrag(distanceMeters(circle.center.lat, circle.center.lon, lngLat.lat, lngLat.lng), done);
      };
      const moveEdge = (event: MapMouseEvent | MapTouchEvent) => {
        if (resizing) resize(event, false);
        else target.getCanvas().style.cursor = onEdge(event) ? 'grab' : '';
      };
      const dropEdge = (event: MapMouseEvent | MapTouchEvent) => {
        if (!resizing) return;
        resizing = false;
        resize(event, true);
      };
      target.on('mousemove', moveEdge);
      target.on('touchmove', moveEdge);
      target.on('mouseup', dropEdge);
      target.on('touchend', dropEdge);

      const startPress = (event: MapMouseEvent | MapTouchEvent) => {
        if (onEdge(event)) {
          // Keeps the map still while the edge is dragged.
          event.preventDefault();
          resizing = true;
          longPressed = true;
          return;
        }
        longPressed = false;
        clearTimeout(pressTimer);
        const touches = (event.originalEvent as TouchEvent).touches;
        if (touches && touches.length > 1) return;
        const { lat, lng } = event.lngLat;
        pressTimer = setTimeout(() => {
          longPressed = true;
          live.current.props.onLongPress({ lat, lon: lng });
        }, LONG_PRESS_MS);
      };
      const endPress = () => clearTimeout(pressTimer);
      target.on('mousedown', startPress);
      target.on('touchstart', startPress);
      target.on('mouseup', endPress);
      target.on('touchend', endPress);
      target.on('move', endPress);

      target.on('click', (event: MapMouseEvent) => {
        if (longPressed) return;
        const { x, y } = event.point;
        const box: [[number, number], [number, number]] = [
          [x - HIT_RADIUS, y - HIT_RADIUS],
          [x + HIT_RADIUS, y + HIT_RADIUS],
        ];
        const nearestFirst = (layers: string[]) =>
          target
            .queryRenderedFeatures(box, { layers: layers.filter((id) => target.getLayer(id)) })
            .map((feature) => {
              const { geometry } = feature;
              // A body answers with its outline: it is under the finger, nothing is nearer.
              if (geometry.type !== 'Point') return { feature, distance: 0 };
              const point = target.project(geometry.coordinates as [number, number]);
              return { feature, distance: Math.hypot(point.x - x, point.y - y) };
            })
            .sort((a, b) => a.distance - b.distance)
            .map(({ feature }) => feature.properties);
        const bodies = (live.current.props.three?.VEHICLE_3D_LAYERS ?? []).filter((id) => target.getLayer(id));
        // In a row of buses, the one under the finger is the one meant.
        const touched = bodies.length ? target.queryRenderedFeatures(event.point, { layers: bodies })[0] : undefined;
        live.current.props.onPress({
          lat: event.lngLat.lat,
          lon: event.lngLat.lng,
          vehicles: touched
            ? [Number(touched.properties.h)]
            : [...new Set(nearestFirst([...VEHICLE_LAYERS, ...bodies]).map((item) => Number(item.h)))],
          stopId: (nearestFirst(STOP_LAYERS)[0]?.id as string | undefined) ?? null,
          sections: touchedSections(target.queryRenderedFeatures(box, { layers: TRAFFIC_LAYERS.filter((id) => target.getLayer(id)) }), { lat: event.lngLat.lat, lon: event.lngLat.lng }),
          detourId: (nearestFirst(DETOUR_LAYERS)[0]?.detour as string | undefined) ?? null,
        });
      });
    };
    void open();
    return () => {
      disposed = true;
      clearTimeout(retry);
      clearTimeout(pressTimer);
      created?.remove();
      map.current = null;
      applied.current = null;
    };
  }, []);

  useEffect(() => {
    const target = map.current;
    const previous = applied.current;
    if (!target || !previous) return;
    const { three: threeBefore } = previous;
    if (previous.mapStyle !== mapStyle || previous.palette !== palette || previous.signScale !== signScale || threeBefore !== three) {
      if (!three) live.current.vehicles3D = EMPTY_COLLECTION;
      target.setStyle(composeStyle(live.current), { diff: true });
    } else {
      if (previous.overlays.lines !== overlays.lines) setData(SOURCES.lines, overlays.lines);
      if (previous.overlays.stops !== overlays.stops) setData(SOURCES.stops, overlays.stops);
      if (previous.overlays.user !== overlays.user) setData(SOURCES.user, overlays.user);
      if (previous.overlays.traffic !== overlays.traffic) setData(SOURCES.traffic, overlays.traffic);
      if (previous.zone !== zone) setData(SOURCES.zone, zoneFeatures(zone));
    }
    if (threeBefore !== three) {
      allowTurning(target, Boolean(three));
      target.setMaxZoom(three ? MAX_ZOOM_3D : MAX_ZOOM);
    }
    applied.current = live.current.props;
  }, [mapStyle, palette, signScale, overlays, zone, three]);

  return <div ref={container} role="region" aria-label={accessibilityLabel} style={{ position: 'absolute', inset: 0 }} />;
}
