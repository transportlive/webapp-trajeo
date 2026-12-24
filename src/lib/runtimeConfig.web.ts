import type { RuntimeConfig } from './runtimeConfig';

const meta = (name: string) => document.querySelector<HTMLMetaElement>(`meta[name="navibee-${name}"]`);

function read(): RuntimeConfig {
  const api = meta('api');
  return { address: api?.content ?? '', local: api?.dataset.local === '1', publisher: (field) => meta(field)?.content ?? '' };
}

/** Written in index.html by deploy/image/start.sh, in the public image only. */
export const runtimeConfig = process.env.EXPO_PUBLIC_RUNTIME_API === '1' ? read() : null;
