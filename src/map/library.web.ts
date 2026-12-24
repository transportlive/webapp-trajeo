type MapLibre = typeof import('maplibre-gl');

/** Copied from maplibre-gl by tools/copy-map-worker.mjs. */
const WORKER_URL = '/maplibre-gl-csp-worker.js';

let library: Promise<MapLibre> | null = null;

export function loadLibrary(): Promise<MapLibre> {
  library ??= import('maplibre-gl/dist/maplibre-gl-csp').then(
    (module) => {
      const maplibre = ('default' in module ? module.default : module) as unknown as MapLibre;
      maplibre.setWorkerUrl(WORKER_URL);
      return maplibre;
    },
    (error: unknown) => {
      library = null;
      throw error;
    },
  );
  return library;
}

/** Started with the app: on a slow network the map is what people wait for. */
export const mapCode: Promise<unknown> = loadLibrary().catch(() => {});
