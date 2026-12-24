import type { RefObject } from 'react';
import { useEffect, useRef, useState } from 'react';
import { mapDriver } from '@/features/mapDriver';
import { registerCamera } from '@/features/mapScene';
import type { LiveMapHandle, MapPadding, Vehicle3DModule } from '@/map/types';
import { MAX_ZOOM } from '@/map/types';
import { motion } from '@/theme/tokens';

/** Below this zoom there is nothing to see in 3D: go to the nearest vehicle. */
const NEAR_ZOOM = 15;
const TILT_MS = 700;

interface CameraInputs {
  map: RefObject<LiveMapHandle | null>;
  /** True once the map is on screen. */
  ready: boolean;
  selected: number | null;
  three: Vehicle3DModule | null;
  /** What covers the map. */
  padding: MapPadding;
  reduced: boolean;
}

/** Moves the camera: where a page asks, into and out of the 3D view, and along with the selected vehicle. */
export function useMapCamera({ map, ready, selected, three, padding, reduced }: CameraInputs) {
  const cameraMs = reduced ? 0 : motion.camera;
  const [following, setFollowing] = useState(false);
  const [lastSelected, setLastSelected] = useState(selected);
  if (lastSelected !== selected) {
    setLastSelected(selected);
    setFollowing(selected !== null);
  }

  useEffect(() => {
    if (!ready) return;
    registerCamera((target) => {
      if ('bbox' in target) map.current?.fitBounds(target.bbox, padding, cameraMs);
      else map.current?.moveTo({ ...target, padding, durationMs: cameraMs });
    });
    return () => registerCamera(null);
  }, [map, padding, cameraMs, ready]);

  const shownThree = useRef(three);
  const chasing = selected !== null && following;
  useEffect(() => {
    if (shownThree.current === three) return;
    shownThree.current = three;
    const camera = map.current?.camera();
    if (!camera || chasing) return;
    const durationMs = reduced ? 0 : TILT_MS;
    if (!three) {
      map.current?.moveTo({ ...camera.center, zoom: Math.min(camera.zoom, MAX_ZOOM), pitch: 0, bearing: 0, durationMs });
      return;
    }
    const center = (camera.zoom < NEAR_ZOOM && mapDriver.nearest(camera.center)) || camera.center;
    map.current?.moveTo({ ...center, ...three.cameraFor3D(true, camera.zoom), padding, durationMs });
  }, [map, three, chasing, padding, reduced]);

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
      const zoom = mapDriver.zoom < 13.5 ? 14.5 : Math.min(mapDriver.zoom, MAX_ZOOM);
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
  }, [map, selected, following, padding, cameraMs, reduced, three]);

  return { following, setFollowing, cameraMs };
}
