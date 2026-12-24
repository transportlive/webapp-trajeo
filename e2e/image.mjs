/**
 * Checks the web image in a browser: `npm run e2e:image -- <image>`.
 * The container runs as in production (read-only, no privilege), with the mock API of this machine.
 * REAL_MAP=1 loads the base map from the internet instead of a stub.
 */
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createServer, request as forward } from 'node:http';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { CORS, findBrowser, until } from './browser.mjs';

const image = process.argv[2];
assert.ok(image, 'usage: node e2e/image.mjs <image>');
const MOCK_PORT = 8098;
const API = `http://localhost:${MOCK_PORT}`;
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const HARDENED = ['--read-only', '--tmpfs', '/tmp', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges', '--cpus', '1', '--memory', '64m'];

const REFUSED = [
  [],
  ['API_URL=http://api.example.org'],
  ['API_URL=http://localhost:8080'],
  ['API_URL=http://api.example.org', 'LOCAL_API=1'],
  ['API_URL=https://example.org//'],
  ['API_URL=https://example.org//api'],
  ['API_URL=https://example.org/api/..'],
  ['API_URL=https://example.org/api?x=1'],
  ['API_URL=https://example.org/api#x'],
  ['API_URL=https://user@api.example.org'],
  ["API_URL=https://api.example.org; script-src 'unsafe-inline'"],
  ['API_URL=https://api.example.org\nhttps://other.example.org'],
  ['API_URL=https://api.example.org"><script>'],
  ...[
    'PUBLISHER_NAME=Example\n<script>',
    'PUBLISHER_NAME=Example\n',
    `PUBLISHER_NAME=${'x'.repeat(121)}`,
    `PUBLISHER_ADDRESS=${'x'.repeat(251)}`,
    'PUBLISHER_ADDRESS=Example\u001b[31m',
    'PUBLISHER_EMAIL=not an address',
    'PUBLISHER_EMAIL="><script>@example.org',
    'PUBLISHER_COMPANY_NUMBER=<b>0</b>',
    'PUBLISHER_VAT_NUMBER=BE"0',
  ].map((setting) => ['API_URL=https://api.example.org', setting]),
];
/** Placeholders, with everything that means something to HTML, sed or the shell. */
const PUBLISHER = {
  PUBLISHER_NAME: `L'Éditeur "Exemple" & Cie </script><script>globalThis.hacked=1</script> &amp; \\1 $(id) \`id\` |`,
  PUBLISHER_ADDRESS: 'Rue de l’Exemple 1, 1000 Bruxelles "><img src=x onerror=globalThis.hacked=1>',
  PUBLISHER_EMAIL: 'contact@example.org',
  PUBLISHER_COMPANY_NUMBER: '0000.000.000',
  PUBLISHER_HOSTING: '-n % \\n /exemple/ <!-- hébergeur',
};
for (const settings of REFUSED) {
  assert.throws(
    () => docker('run', '--rm', ...HARDENED, ...settings.flatMap((setting) => ['-e', setting]), image),
    (error) => /(API_URL|PUBLISHER_\w+) (is|must)/.test(String(error.stderr)),
    `should not start with ${JSON.stringify(settings)}`,
  );
}

const containers = [];
const start = (api) => {
  const id = docker('run', '-d', ...HARDENED, '-e', `API_URL=${api}`, '-e', 'LOCAL_API=1', ...Object.entries(PUBLISHER).flatMap(([key, value]) => ['-e', `${key}=${value}`]), '-p', '127.0.0.1::8080', image);
  containers.push(id);
  return { id, port: Number(docker('port', id, '8080/tcp').split(':').pop()) };
};

/** One origin for both, like the example of the README: /api/ goes to the API without its prefix. */
async function startProxy(sitePort) {
  const target = ({ url, method, headers }) => {
    const isApi = url.startsWith('/api/');
    return { host: 'localhost', port: isApi ? MOCK_PORT : sitePort(), path: isApi ? url.slice(4) : url, method, headers };
  };
  const server = createServer((incoming, outgoing) => {
    incoming.pipe(forward(target(incoming), (answer) => answer.pipe(outgoing.writeHead(answer.statusCode, answer.headers))).on('error', () => outgoing.destroy()));
  });
  server.on('upgrade', (incoming, socket, head) => {
    const onward = forward(target(incoming));
    onward.on('upgrade', ({ rawHeaders }, upstream, first) => {
      const lines = rawHeaders.flatMap((value, i) => (i % 2 ? [] : [`${value}: ${rawHeaders[i + 1]}`]));
      socket.write(`HTTP/1.1 101 Switching Protocols\r\n${lines.join('\r\n')}\r\n\r\n`);
      socket.write(first);
      upstream.write(head);
      for (const [from, to] of [[socket, upstream], [upstream, socket]]) from.on('error', () => to.destroy()).on('close', () => to.destroy()).pipe(to);
    });
    onward.on('error', () => socket.destroy()).end();
  });
  await new Promise((resolve) => server.listen(0, 'localhost', resolve));
  return server;
}

let mock;
let browser;
let proxy;

/** `api`: what the image was given. `base`: where the browser opens it. */
async function check(base, api, id) {
  await until(() => fetch(`${base}/healthz`).then((response) => response.ok, () => false), 'the site');
  assert.notEqual(docker('exec', id, 'id', '-u'), '0');

  const head = async (path) => fetch(base + path, { headers: { 'accept-encoding': 'gzip' } });
  const page = await head('/stop/any?from=link');
  assert.equal(page.headers.get('cache-control'), 'no-cache');
  assert.match(page.headers.get('content-security-policy'), /default-src 'none'/);
  const html = await page.text();
  const bundle = await head(/src="(\/_expo\/static\/[^"]+\.js)"/.exec(html)[1]);
  assert.match(bundle.headers.get('cache-control'), /max-age=31536000/);
  assert.equal(bundle.headers.get('content-encoding'), 'gzip');
  assert.equal(bundle.headers.get('x-content-type-options'), 'nosniff');
  assert.equal((await head('/_expo/static/js/web/none.js')).status, 404);

  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'fr-BE' });
  const problems = [];
  const sockets = [];
  const workers = [];
  const hosts = new Set();
  const requests = [];
  const visit = async (path) => {
    const tab = await context.newPage();
    tab.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
    tab.on('pageerror', (error) => problems.push(error.message));
    tab.on('websocket', (socket) => socket.on('framereceived', () => sockets.push(socket.url())));
    tab.on('worker', (worker) => workers.push(worker.url()));
    tab.on('request', (request) => {
      if (!request.url().startsWith('http')) return;
      requests.push(request.url());
      hosts.add(new URL(request.url()).host);
    });
    if (!process.env.REAL_MAP) await tab.route(/tiles\.openfreemap\.org/, (route) => route.fulfill({ json: { version: 8, sources: {}, layers: [] }, headers: CORS }));
    await tab.goto(base + path);
    return tab;
  };
  const map = await visit('/');
  await map.locator('.maplibregl-canvas').first().waitFor();
  await map.getByText(/véhicules? affichés?/).first().waitFor();
  await until(() => sockets.length > 0, 'no message on the live socket');
  assert.equal(sockets[0], `${api.replace('http', 'ws')}/v1/live`);
  await until(() => workers.some((url) => url.endsWith('/maplibre-gl-csp-worker.js')), 'the map worker did not start');

  const { stops } = await (await fetch(`${API}/v1/search?q=gare`)).json();
  const link = await visit(`/stop/${encodeURIComponent(stops[0].id)}`);
  await link.getByText(stops[0].name).first().waitFor();
  const legal = await visit('/legal/mentions');
  for (const value of Object.values(PUBLISHER)) await legal.getByText(value, { exact: true }).waitFor();
  assert.equal(await legal.evaluate(() => globalThis.hacked), undefined);
  // What was not given is said in the page and in the log, without the values.
  await legal.getByText('À compléter par l’éditeur avant toute publication.').first().waitFor();
  const { stderr: log } = spawnSync('docker', ['logs', id], { encoding: 'utf8' });
  assert.match(log, /WARNING: the legal pages are incomplete.*set: MODERATION_CONTACT$/m);
  // The policy blocks what it does not name.
  const blocked = await link.evaluate(() => fetch('https://example.org/').then(() => false, () => true));
  assert.ok(blocked);
  assert.equal(problems.filter((text) => !text.includes('example.org')).join('\n'), '');
  if (process.env.SHOTS) {
    await new Promise((resolve) => setTimeout(resolve, 5000));
    await map.screenshot({ path: `${process.env.SHOTS}/image-map.png` });
    await link.screenshot({ path: `${process.env.SHOTS}/image-stop.png` });
  }
  // Everything that is shown or opened starts with the same address.
  const developers = await visit('/developers');
  await developers.getByText(`${api}/v1/mcp`, { exact: true }).first().waitFor();
  const [opened] = await Promise.all([context.waitForEvent('page'), developers.getByRole('link', { name: /OpenAPI/ }).first().click()]);
  await opened.waitForURL(`${api}/v1/openapi.json`);
  for (const url of requests.filter((address) => /\/v1\//.test(address))) assert.ok(url.startsWith(`${api}/v1/`), url);
  assert.equal(problems.filter((text) => !text.includes('example.org')).join('\n'), '');
  await context.close();
  console.log(`image checked at ${base}: ${[...hosts].join(', ')}, live on ${sockets[0]}`);
}

try {
  mock = spawn('node', ['tools/mock/server.ts'], { cwd: fileURLToPath(new URL('..', import.meta.url)), env: { ...process.env, PORT: String(MOCK_PORT) }, stdio: 'ignore' });
  await until(() => fetch(`${API}/v1/config`).then((response) => response.ok, () => false), 'mock API');
  browser = await chromium.launch({ executablePath: findBrowser(), headless: true, args: ['--enable-unsafe-swiftshader'] });

  const apart = start(API);
  await check(`http://localhost:${apart.port}`, API, apart.id);

  let sitePort;
  proxy = await startProxy(() => sitePort);
  const origin = `http://localhost:${proxy.address().port}`;
  // The slash at the end is accepted, and dropped.
  const together = start(`${origin}/api/`);
  sitePort = together.port;
  await check(origin, `${origin}/api`, together.id);
} finally {
  await browser?.close();
  proxy?.closeAllConnections();
  proxy?.close();
  mock?.kill();
  if (containers.length) docker('rm', '-f', ...containers);
}
