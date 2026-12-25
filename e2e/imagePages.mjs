/** What a search engine gets from the web image, with a small server in the place of the API. Called by image.mjs. */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { until } from './browser.mjs';

const SITE = 'https://site.example.org';
const POLICY = "default-src 'none'; style-src 'sha256-test'";

export const REFUSED = [
  'SITE_URL=http://site.example.org',
  'SITE_URL=https://site.example.org/',
  'SITE_URL=https://user@site.example.org',
  'SITE_URL=https://site.example.org"><script>',
  'PAGES_URL=http://backend:8080/pages',
  "PAGES_URL=http://backend:8080; return 200 'x'",
].map((setting) => ['API_URL=https://api.example.org', setting]).concat([['API_URL=https://site.example.org/api', `SITE_URL=${SITE}`]]);

/** Without SITE_URL. */
export async function checkClosed(base) {
  const robots = async (path) => (await fetch(base + path)).headers.get('x-robots-tag');
  for (const path of ['/', '/stop/any', '/account', '/tv', '/fr/']) assert.equal(await robots(path), 'noindex', path);
  assert.match(await (await fetch(`${base}/robots.txt`)).text(), /^User-agent: \*\nDisallow: \/$/m);
  assert.doesNotMatch(await (await fetch(base)).text(), /canonical|og:url/);
}

export async function checkPublic(image, docker, hardened) {
  const asked = [];
  const server = createServer((request, response) => {
    asked.push(request);
    const isFound = !request.url.endsWith('none');
    response.writeHead(isFound ? 200 : 404, { 'content-type': 'text/html', 'cache-control': 'max-age=60', 'content-security-policy': POLICY, 'x-frame-options': 'DENY', ...(!isFound && { 'x-robots-tag': 'noindex' }) });
    response.end(request.url.startsWith('/pages/preview/') ? `<title>${request.url}</title>` : `page of ${request.url}`);
  });
  await new Promise((resolve) => server.listen(0, '0.0.0.0', resolve));
  // The address, not the name: nginx asks the DNS and never reads /etc/hosts, where Docker on Linux writes this name.
  const hosts = docker('run', '--rm', '--add-host', 'host.docker.internal:host-gateway', '--entrypoint', 'cat', image, '/etc/hosts');
  const host = hosts.match(/^(\d+(?:\.\d+){3})\s+host\.docker\.internal$/m)?.[1];
  assert.ok(host, 'address of this computer, seen from a container');
  const settings = ['API_URL=https://site.example.org/api', `SITE_URL=${SITE}`, `PAGES_URL=http://${host}:${server.address().port}`];
  let container;
  try {
    container = docker('run', '-d', ...hardened, ...settings.flatMap((setting) => ['-e', setting]), '-p', '127.0.0.1::8080', image);
    const base = `http://localhost:${docker('port', container, '8080/tcp').split(':').pop()}`;
    await until(() => fetch(`${base}/healthz`).then((response) => response.ok, () => false), 'the public site');
    const get = async (path, more = {}) => {
      const response = await fetch(base + path, { headers: { cookie: 'private=1', authorization: 'Bearer none', ...more } });
      return { status: response.status, headers: response.headers, robots: response.headers.get('x-robots-tag'), text: await response.text() };
    };

    const home = await get('/');
    assert.equal(home.robots, null);
    assert.equal(home.text.match(/<title>/g).length, 1);
    assert.equal(home.text.match(/<h1>/g).length, 1);
    assert.ok(home.text.includes(`<link rel="canonical" href="${SITE}/" />`) && !home.text.includes('@SITE@') && !home.text.includes('@APP@'));
    assert.match(home.headers.get('content-security-policy'), /connect-src 'self' https:\/\/site\.example\.org\/api\/ wss:\/\/site\.example\.org\/api\/ /);
    for (const [query, wanted, title, expected] of [
      ['', undefined, /^Bus, trams, métros/, 'fr'],
      ['', 'nl-BE,nl;q=0.9,fr;q=0.8', /^Bussen, trams/, 'nl'],
      ['', 'de-DE,de;q=0.9,en;q=0.8,fr;q=0.7', /^Buses, trams/, 'en'],
      ['?lang=nl', 'fr-BE,fr', /^Bussen, trams/, 'nl'],
      ['?lang=../index', 'de', /^Bus, trams, métros/, 'fr'],
    ]) {
      // A name of a language is asked for by hand: fetch adds "*" by itself.
      const answer = await get(`/${query}`, { 'accept-language': wanted ?? '*' });
      assert.match(answer.text.match(/<title>(.*)<\/title>/)[1], title, `${query} ${wanted}`);
      assert.ok(answer.text.includes(`<html lang="${expected}"`));
      assert.match(answer.headers.get('vary'), /Accept-Language/);
      assert.equal(answer.headers.get('x-frame-options'), home.headers.get('x-frame-options'));
      // The same four links on each, those of the public pages in return.
      for (const [code, path] of [['fr', '/fr/'], ['nl', '/nl/'], ['en', '/en/'], ['x-default', '/']]) assert.ok(answer.text.includes(`<link rel="alternate" hreflang="${code}" href="${SITE}${path}" />`), code);
      assert.equal(JSON.parse(answer.text.match(/ld\+json">(.*)<\/script>/)[1])['@graph'].length, 2);
    }
    for (const path of ['/stop/any', '/account', '/tv', '/boards/connect', '/photos/mine', '/search?q=x', '/legal/mentions']) {
      const screen = await get(path);
      assert.deepEqual([screen.status, screen.robots], [200, 'noindex'], path);
      assert.doesNotMatch(screen.text, /canonical|id="intro"/);
    }
    for (const path of ['/unknown', '/FR/', '/pages/fr/', '/api/v1/me', '/home.html', '/home.fr.html', '/wp-login.php']) assert.equal((await get(path)).status, 404, path);
    for (const path of ['/share.jpg', '/logo-64.png', '/favicon.ico']) assert.deepEqual([(await get(path)).status, (await get(path)).robots], [200, null], path);

    // A shared stop has its name in the page of the app, for everyone and with the policy of the app.
    const title = (text) => [...text.matchAll(/<title>(.*?)<\/title>/g)].map(([, words]) => words);
    asked.length = 0;
    const encoded = 'tec:H%C3%A2%5F%2A%20%3Cscript%3E%0D%0AX-Bad:1';
    for (const address of [`/stop/${encoded}`, `/stop/${encoded}?fbclid=1`]) {
      const stop = await get(address);
      assert.deepEqual([stop.status, stop.robots, title(stop.text)], [200, 'noindex', [`/pages/preview/stop/${encoded}`]], address);
      assert.match(stop.text, /<div id="root"><\/div>/);
      assert.doesNotMatch(stop.text, /<!--#|canonical/);
      assert.match(stop.headers.get('content-security-policy'), /script-src 'self'/);
      assert.equal(stop.headers.get('cache-control'), 'no-cache');
      assert.equal(stop.headers.get('x-bad'), null);
    }
    // The same page for every reader, in the language of its operator until the app runs. The first page keeps its own.
    for (const wanted of ['nl-BE,nl', 'en', 'fr']) {
      const shared = await get(`/stop/${encoded}`, { 'accept-language': wanted });
      assert.match(shared.text, /<html lang="fr"/);
      assert.doesNotMatch(shared.headers.get('vary') ?? '', /language/i);
      assert.match((await get('/', { 'accept-language': wanted })).text, new RegExp(`<html lang="${wanted.slice(0, 2)}"`));
    }
    assert.equal(asked.length, 1, 'kept, whatever the query and the language');
    for (const path of ['/stop/delijn:1', '/stop/delijn%3A1']) assert.match((await get(path)).text, /<html lang="nl"/, path);
    asked.length = 1;
    assert.ok(!('cookie' in asked[0].headers) && !('authorization' in asked[0].headers) && !('x-bad' in asked[0].headers));
    const app = title((await get('/account')).text);
    assert.equal(app.length, 1);
    // No name: the words of the app. What is not an id does not reach the API.
    for (const path of ['/stop/none', '/stop/a/b', '/stop/a%zz"', `/stop/${'x'.repeat(201)}`, '/stop/<!--%23echo var="host"-->']) {
      const plain = await get(path);
      assert.deepEqual([plain.status, title(plain.text)], [path.includes('%zz') ? 400 : 200, path.includes('%zz') ? title(plain.text) : app], path);
      if (plain.status === 200) assert.equal(plain.text.match(/name="description"/g).length, 1);
    }
    assert.equal(asked.length, 2);
    assert.deepEqual([(await get('/preview')).text, asked.length], ['', 2], 'for the web server only');

    asked.length = 0;
    const page = await get('/fr/ville/namur?utm=1');
    assert.deepEqual([page.status, page.text, page.robots], [200, 'page of /pages/fr/ville/namur', null]);
    assert.equal(page.headers.get('content-security-policy'), POLICY, 'one policy: that of the page');
    assert.equal(page.headers.get('x-frame-options'), 'DENY', 'once');
    await get('/fr/ville/namur?utm=2');
    // The same page for every reader, in the language of its operator until the app runs. The first page keeps its own.
    for (const wanted of ['nl-BE,nl', 'en', 'fr']) {
      const shared = await get(`/stop/${encoded}`, { 'accept-language': wanted });
      assert.match(shared.text, /<html lang="fr"/);
      assert.doesNotMatch(shared.headers.get('vary') ?? '', /language/i);
      assert.match((await get('/', { 'accept-language': wanted })).text, new RegExp(`<html lang="${wanted.slice(0, 2)}"`));
    }
    assert.equal(asked.length, 1, 'kept, whatever the query and the language');
    for (const path of ['/stop/delijn:1', '/stop/delijn%3A1']) assert.match((await get(path)).text, /<html lang="nl"/, path);
    asked.length = 1;
    assert.ok(!('cookie' in asked[0].headers) && !('authorization' in asked[0].headers) && !('x-forwarded-for' in asked[0].headers));
    const missing = await get('/fr/none');
    assert.deepEqual([missing.status, missing.robots], [404, 'noindex']);
    for (const path of ['/robots.txt', '/sitemap.xml', '/sitemaps/general.xml', '/llms.txt', '/nl/', '/en']) assert.equal((await get(path)).text, `page of /pages${path}`);

    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    assert.equal((await get('/nl/stad/gent')).status, 503);
    const unnamed = await get('/stop/other');
    assert.deepEqual([unnamed.status, title(unnamed.text)], [200, app], 'the app opens without its API');
    assert.deepEqual(title((await get(`/stop/${encoded}`)).text), [`/pages/preview/stop/${encoded}`]);
    assert.equal((await get('/fr/ville/namur')).status, 200, 'what was read stays');
  } finally {
    server.close();
    if (container) docker('rm', '-f', container);
  }
}
