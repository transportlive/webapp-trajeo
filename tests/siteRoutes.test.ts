import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

/** First part of each address: groups such as `(tabs)` are not part of it. */
function firstParts(dir: string): string[] {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    if (entry.name.startsWith('_') || entry.name.startsWith('+')) return [];
    if (entry.isDirectory()) return entry.name.startsWith('(') ? firstParts(join(dir, entry.name)) : [entry.name];
    const name = entry.name.replace(/\.tsx$/, '');
    return name === 'index' ? [] : [name];
  });
}

describe('addresses of the web image', () => {
  it('knows every screen of the app, and nothing else', () => {
    const [, list] = /location ~ \^\/\(([a-z|]+)\)\(\/\|\$\) \{/.exec(read('deploy/image/nginx.conf')) ?? [];
    const screens = [...new Set(firstParts('src/app'))].sort();
    expect(list?.split('|')).toEqual(screens);
    // The API and the pages for search engines are on the same origin.
    for (const taken of ['api', 'pages', 'sitemaps', 'fr', 'nl', 'en']) expect(screens).not.toContain(taken);
  });

  it('describes the app with the words of the pages, without claiming to be a carrier', () => {
    const home = read('deploy/image/home-head.html') + read('deploy/image/home-public.html') + read('deploy/image/home-body.html');
    expect(home).toContain('indépendant');
    expect(home).not.toMatch(/officiel/i);
    const [, data] = /<script type="application\/ld\+json">(.*)<\/script>/.exec(home) ?? [];
    expect(JSON.parse(data ?? '')['@graph']).toHaveLength(2);
  });
});
