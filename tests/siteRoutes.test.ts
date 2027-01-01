import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { en as english } from '@/i18n/en';
import { fr } from '@/i18n/fr';
import { nl as dutch } from '@/i18n/nl';

const [nl, en] = [dutch.strings, english.strings];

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

  it.each([
    ['fr', 'indépendant', fr],
    ['nl', 'onafhankelijk', nl],
    ['en', 'independent', en],
  ] as const)('describes the app in %s with the words of the pages, without claiming to be a carrier', (language, independent, texts) => {
    const home = ['head', 'public', 'body'].map((part) => read(`deploy/image/home/${part}.${language}.html`)).join('');
    expect(home).toContain(independent);
    expect(home).not.toMatch(/offici[eë]e?l/i);
    // The app gives the same title to the tab.
    expect(home).toContain(`<title>${texts.map.homeTitle} | @APP@</title>`);
    for (const code of ['fr', 'nl', 'en']) expect(home).toContain(`hreflang="${code}" href="@SITE@/${code}/"`);
    const [, data] = /<script type="application\/ld\+json">(.*)<\/script>/.exec(home) ?? [];
    expect(JSON.parse(data ?? '')['@graph']).toHaveLength(2);
  });
});
