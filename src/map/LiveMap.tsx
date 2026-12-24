import { Camera, GeoJSONSource, Images, Layer, Map as NativeMap } from '@maplibre/maplibre-react-native';
import type { CameraRef, LayerProps, MapRef } from '@maplibre/maplibre-react-native';
import type { FeatureCollection } from 'geojson';
import { memo, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import type { Ref } from 'react';
import { StyleSheet, View } from 'react-native';
import type { AppLayer } from './layers';
import { DETOUR_LAYERS, SOURCES, STOP_LAYERS, VEHICLE_LAYERS, buildLayers } from './layers';
import { pictureAssets } from './pictures';
import { spriteAssets } from './spriteAssets';
import { TRAFFIC_LAYERS, touchedSections } from './traffic';
import type { LiveMapProps, MapCamera, MapPadding } from './types';
import { EMPTY_COLLECTION, HIT_RADIUS, MAX_ZOOM, MAX_ZOOM_3D } from './types';
import { zoneFeatures } from './zone';

type RenderedLayer = Omit<AppLayer, 'source'> & { source?: string };
const renderLayers = (layers: RenderedLayer[], beforeId?: string) =>
  layers.map(({ source: _source, ...layer }) => <Layer key={layer.id} beforeId={beforeId} {...(layer as LayerProps)} />);

const FLAT_OPTIONS = { buffer: 64 };

interface VehicleSourceHandle {
  setData: (data: FeatureCollection) => void;
}

/** Leaf that owns the moving data: a new position renders this node only. */
const VehicleSource = memo(function VehicleSource({ id, options, layers, under, beforeId, ref }: {
  id: string;
  options: { buffer: number; maxzoom?: number; tolerance?: number };
  layers: RenderedLayer[];
  /** Layers to insert under the one named by `beforeId`. */
  under?: RenderedLayer[];
  beforeId?: string;
  ref: Ref<VehicleSourceHandle>;
}) {
  const [data, setData] = useState(EMPTY_COLLECTION);
  useImperativeHandle(ref, () => ({ setData }), []);
  const children = useMemo(() => [...renderLayers(under ?? [], beforeId), ...renderLayers(layers)], [layers, under, beforeId]);
  return (
    <GeoJSONSource id={id} data={data} {...options}>
      {children}
    </GeoJSONSource>
  );
});

export function LiveMap({
  mapStyle,
  palette,
  scheme,
  three,
  initialView,
  overlays,
  zone,
  signScale,
  accessibilityLabel,
  onViewChange,
  onUserMove,
  onCameraStep,
  onPress,
  onLongPress,
  ref,
}: LiveMapProps) {
  const map = useRef<MapRef>(null);
  const camera = useRef<CameraRef>(null);
  const vehicles = useRef<VehicleSourceHandle>(null);
  const vehicles3D = useRef<VehicleSourceHandle>(null);
  const zoom = useRef(8);
  const size = useRef({ width: 0, height: 0 });
  const padding = useRef<MapPadding>({ top: 0, right: 0, bottom: 0, left: 0 });
  const view = useRef<MapCamera | null>(null);
  const layers = useMemo(() => buildLayers(palette, signScale), [palette, signScale]);
  const zoneData = useMemo(() => zoneFeatures(zone), [zone]);
  const bodies = useMemo(
    () => three?.buildLayers3D(palette, scheme, layers.vehicles.find((layer) => layer.id === 'vehicle-sign')!),
    [three, palette, scheme, layers],
  );
  const flat = useMemo(() => (three ? three.fadeFlatLayers(layers.vehicles) : layers.vehicles), [three, layers]);
  // Only the buildings are part of the style; the bodies slide under them.
  const style = useMemo(
    () => (three ? { ...mapStyle, layers: three.insertLayers3D(mapStyle.layers, { ground: [], bodies: [], signs: [] }, scheme) } : mapStyle),
    [three, mapStyle, scheme],
  );
  const hasBuildings = style.layers.some((layer) => layer.id === 'app-buildings-3d');
  const under = useMemo(() => (bodies ? [...bodies.ground, ...bodies.bodies] : []), [bodies]);
  useEffect(() => {
    if (!three && zoom.current > MAX_ZOOM) void camera.current?.zoomTo(MAX_ZOOM, { duration: 0 });
  }, [three]);

  const readCamera = (state: { center: [number, number]; zoom: number; bearing: number; pitch: number; bounds: [number, number, number, number] }) => {
    const { width, height } = size.current;
    const { top, right, bottom, left } = padding.current;
    zoom.current = state.zoom;
    view.current = {
      bbox: state.bounds,
      center: { lon: state.center[0], lat: state.center[1] },
      zoom: state.zoom,
      bearing: state.bearing,
      pitch: state.pitch,
      height,
      anchor: { x: (left + width - right) / 2, y: (top + height - bottom) / 2 },
    };
    return view.current;
  };

  useImperativeHandle(ref, () => ({
    setVehicles: (data) => vehicles.current?.setData(data),
    setVehicles3D: (data) => vehicles3D.current?.setData(data),
    camera: () => view.current,
    jumpTo: ({ center, bearing, pitch, zoom: nextZoom }, nextPadding) => {
      padding.current = nextPadding;
      camera.current?.jumpTo({ center: [center.lon, center.lat], bearing, pitch, zoom: nextZoom, padding: nextPadding });
    },
    moveTo: ({ lat, lon, zoom: nextZoom, padding: nextPadding, durationMs, linear, pitch, bearing }) => {
      if (nextPadding) padding.current = nextPadding;
      void camera.current?.easeTo({
        center: [lon, lat],
        duration: durationMs,
        easing: linear ? 'linear' : 'ease',
        ...(nextZoom === undefined ? null : { zoom: nextZoom }),
        ...(pitch === undefined ? null : { pitch }),
        ...(bearing === undefined ? null : { bearing }),
        ...(nextPadding ? { padding: nextPadding } : null),
      });
    },
    fitBounds: (bbox, nextPadding, durationMs) => {
      padding.current = nextPadding;
      void camera.current?.fitBounds(bbox, { padding: nextPadding, duration: durationMs, easing: 'ease' });
    },
    zoomBy: (delta) => {
      void camera.current?.zoomTo(zoom.current + delta, { duration: 200 });
    },
  }), []);

  const press = async (lon: number, lat: number, x: number, y: number) => {
    const box: [[number, number], [number, number]] = [
      [x - HIT_RADIUS, y - HIT_RADIUS],
      [x + HIT_RADIUS, y + HIT_RADIUS],
    ];
    const [buses, stops, detours, streets] = await Promise.all([
      map.current?.queryRenderedFeatures(box, { layers: [...VEHICLE_LAYERS, ...(three?.VEHICLE_3D_LAYERS ?? [])] }) ?? [],
      map.current?.queryRenderedFeatures(box, { layers: STOP_LAYERS }) ?? [],
      map.current?.queryRenderedFeatures(box, { layers: DETOUR_LAYERS }) ?? [],
      map.current?.queryRenderedFeatures(box, { layers: TRAFFIC_LAYERS }) ?? [],
    ]);
    const distance = (feature: GeoJSON.Feature) => {
      // A body answers with its outline: it is under the finger, nothing is nearer.
      if (feature.geometry.type !== 'Point') return 0;
      const [featureLon, featureLat] = feature.geometry.coordinates;
      return Math.hypot((featureLon - lon) * Math.cos((lat * Math.PI) / 180), featureLat - lat);
    };
    const handles = [...buses].sort((a, b) => distance(a) - distance(b)).map((feature) => Number(feature.properties?.h));
    const stop = [...stops].sort((a, b) => distance(a) - distance(b))[0];
    onPress({
      lat,
      lon,
      vehicles: [...new Set(handles)],
      stopId: (stop?.properties?.id as string) ?? null, sections: touchedSections(streets, { lat, lon }),
      detourId: (detours[0]?.properties?.detour as string) ?? null,
    });
  };

  return (
    <View
      onLayout={({ nativeEvent: { layout } }) => {
        size.current = { width: layout.width, height: layout.height };
      }}
      style={StyleSheet.absoluteFill}
      accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel}>
      <NativeMap
        ref={map}
        style={StyleSheet.absoluteFill}
        mapStyle={style}
        light={three?.light3D(scheme)}
        attribution={false}
        logo={false}
        compass={false}
        touchRotate={three !== null}
        touchPitch={three !== null}
        onPress={({ nativeEvent }) => {
          const [lon, lat] = nativeEvent.lngLat;
          void press(lon, lat, nativeEvent.point[0], nativeEvent.point[1]);
        }}
        onLongPress={({ nativeEvent }) => onLongPress({ lon: nativeEvent.lngLat[0], lat: nativeEvent.lngLat[1] })}
        onRegionWillChange={({ nativeEvent }) => {
          if (nativeEvent.userInteraction) onUserMove();
        }}
        onRegionIsChanging={
          three
            ? ({ nativeEvent }) => {
                readCamera(nativeEvent);
                onCameraStep();
              }
            : undefined
        }
        onRegionDidChange={({ nativeEvent }) => {
          const { bbox, center, zoom: nextZoom } = readCamera(nativeEvent);
          onViewChange({ bbox, center, zoom: nextZoom });
        }}
      >
        <Camera
          ref={camera}
          minZoom={5.5}
          maxZoom={three ? MAX_ZOOM_3D : MAX_ZOOM}
          initialViewState={
            'bbox' in initialView
              ? { bounds: initialView.bbox, padding: initialView.padding }
              : { center: [initialView.center.lon, initialView.center.lat], zoom: initialView.zoom }
          }
        />
        <Images images={{ ...spriteAssets, ...pictureAssets }} />
        <GeoJSONSource id={SOURCES.zone} data={zoneData}>
          {renderLayers(layers.zone)}
        </GeoJSONSource>
        <GeoJSONSource id={SOURCES.traffic} data={overlays.traffic}>
          {renderLayers(layers.traffic)}
        </GeoJSONSource>
        <GeoJSONSource id={SOURCES.lines} data={overlays.lines}>
          {renderLayers(layers.lines)}
        </GeoJSONSource>
        <GeoJSONSource id={SOURCES.stops} data={overlays.stops}>
          {renderLayers(layers.stops)}
        </GeoJSONSource>
        <GeoJSONSource id={SOURCES.user} data={overlays.user}>
          {renderLayers(layers.user)}
        </GeoJSONSource>
        <VehicleSource ref={vehicles} id={SOURCES.vehicles} options={FLAT_OPTIONS} layers={flat} />
        {three && bodies ? (
          <VehicleSource
            ref={vehicles3D}
            id={three.SOURCE_3D}
            options={three.SOURCE_3D_OPTIONS}
            under={under}
            beforeId={hasBuildings ? 'app-buildings-3d' : undefined}
            layers={bodies.signs}
          />
        ) : null}
      </NativeMap>
    </View>
  );
}
