/** Serves the map worker as a plain file: bundling it breaks it, and a CSP can allow it. */
import { copyFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const library = dirname(createRequire(import.meta.url).resolve('maplibre-gl/package.json'));
mkdirSync(join(root, 'public'), { recursive: true });
copyFileSync(join(library, 'dist/maplibre-gl-csp-worker.js'), join(root, 'public/maplibre-gl-csp-worker.js'));
