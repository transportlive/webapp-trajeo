/**
 * Headless end-to-end checks: `npm run e2e`.
 * Builds the web app against the mock API, serves both and drives an installed
 * Chromium browser. Nothing leaves this machine: the base map is stubbed.
 * E2E_BROWSER gives the path of the browser when it is not found alone.
 */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = fileURLToPath(new URL('..', import.meta.url));
const MOCK_PORT = 8097;
const API = `http://localhost:${MOCK_PORT}`;
const BROWSERS = [
  process.env.E2E_BROWSER,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ttf': 'font/ttf', '.webmanifest': 'application/manifest+json' };
const CORS = { 'access-control-allow-origin': '*', 'access-control-expose-headers': '*' };

let base;
let browser;
let mock;
let site;
let dist;

/** The sample policy of deploy/, with the API of this run instead of the example. */
function hostHeaders() {
  const [everywhere] = readFileSync(join(root, 'deploy/_headers'), 'utf8').split('\n/_expo/');
  const headers = [...everywhere.matchAll(/^ {2}([\w-]+): (.+)$/gm)].map(([, name, value]) => [
    name,
    value.replaceAll('https://api.example.org', API).replaceAll('wss://api.example.org', API.replace('http', 'ws')),
  ]);
  assert.ok(headers.some(([name]) => name === 'Content-Security-Policy'));
  // Plain HTTP here.
  return Object.fromEntries(headers.filter(([name]) => name !== 'Strict-Transport-Security'));
}

function serve(folder) {
  const headers = hostHeaders();
  const server = createServer((request, response) => {
    // Names of exported files need no decoding, and a malformed address must reach the app.
    const path = join(folder, normalize(new URL(request.url, 'http://x').pathname));
    const file = extname(path) && existsSync(path) ? path : join(folder, 'index.html');
    response.writeHead(200, { ...headers, 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

async function until(check, what, timeoutMs = 10_000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.fail(`timeout: ${what}`);
}

/** A page with a stubbed base map. `prepare` adds the answers of one scenario. */
async function open(path, prepare, options = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'fr-BE', serviceWorkers: 'block', ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const errors = [];
  page.on('console', (message) => {
    if (/Content Security Policy/i.test(message.text())) errors.push(message.text());
  });
  const requests = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => requests.push(request.url()));
  await page.route(/tiles\.openfreemap\.org/, (route) => route.fulfill({ json: { version: 8, sources: {}, layers: [] }, headers: CORS }));
  await prepare?.(page);
  await page.goto(base + path);
  return { page, errors, requests, text: () => page.locator('#root').innerText(), close: () => context.close() };
}

const feedMode = (mode) => (page) =>
  page.route(`${API}/v1/config`, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), feedMode: mode } });
  });

before(async () => {
  const executablePath = BROWSERS.find((path) => path && existsSync(path));
  assert.ok(executablePath, 'no Chromium browser found: set E2E_BROWSER');
  dist = mkdtempSync(join(tmpdir(), 'navibee-e2e-'));
  execFileSync('npm', ['run', '-s', 'worker'], { cwd: root });
  // --clear: Metro would otherwise reuse the API address of an earlier build.
  execFileSync('npx', ['expo', 'export', '--clear', '--platform', 'web', '--output-dir', dist], {
    cwd: root,
    env: { ...process.env, EXPO_PUBLIC_API_URL: API, CI: '1' },
    stdio: 'ignore',
  });
  mock = spawn('node', ['tools/mock/server.ts'], { cwd: root, env: { ...process.env, PORT: String(MOCK_PORT) }, stdio: 'ignore' });
  await until(() => fetch(`${API}/v1/config`).then((response) => response.ok, () => false), 'mock API');
  site = await serve(dist);
  base = `http://localhost:${site.address().port}`;
  browser = await chromium.launch({ executablePath, headless: true, args: ['--enable-unsafe-swiftshader'] });
});

after(async () => {
  await browser?.close();
  site?.close();
  mock?.kill();
  if (dist) rmSync(dist, { recursive: true, force: true });
});

test('a recording is never called live, a live feed is', async () => {
  const replay = await open('/', feedMode('replay'));
  await replay.page.getByText(/véhicules? affichés?/).waitFor();
  assert.doesNotMatch(await replay.text(), /en direct/i);
  assert.match(await replay.text(), /Démonstration/);
  await replay.close();
  const live = await open('/', feedMode('live'));
  await live.page.getByText(/véhicules? en direct/).waitFor();
  await live.close();
});

test('fresh positions are never announced as old at launch', async () => {
  // The clock of the phone is one hour ahead of the service, as with a recording.
  const { page, text, close } = await open('/', (target) =>
    target.addInitScript(() => {
      const real = Date.now.bind(Date);
      Date.now = () => real() + 3_600_000;
    }),
  );
  await page.getByText(/\d+ véhicules?/).first().waitFor();
  for (let i = 0; i < 20; i++) {
    assert.doesNotMatch(await text(), /il y a 1 h|n’envoie plus/);
    await page.waitForTimeout(100);
  }
  await close();
});

test('a recording that restarts during the launch does not look old', async () => {
  let calls = 0;
  const { page, text, close } = await open('/', (target) =>
    target.route(`${API}/**`, async (route) => {
      const response = await route.fetch();
      const headers = { ...response.headers() };
      delete headers['x-service-time'];
      if (!route.request().url().endsWith('/v1/config')) return route.fulfill({ response, headers });
      const json = await response.json();
      // The first answer dates from the end of the previous loop.
      return route.fulfill({ response, headers, json: { ...json, serverTime: json.serverTime + (calls++ === 0 ? 420 : 0) } });
    }),
  );
  await page.getByText(/\d+ véhicules?/).first().waitFor();
  await until(async () => /il y a \d+ s/.test(await text()), 'the clock was not asked again', 3_000);
  assert.ok(calls >= 2);
  await close();
});

test('the past opens on the first recorded moment', async () => {
  const { page, requests, close } = await open('/past', async (target) => {
    let first = null;
    await target.route(/\/v1\/history\?/, async (route) => {
      const from = Number(new URL(route.request().url()).searchParams.get('from'));
      first ??= from;
      if (from === first) await route.fulfill({ body: '', headers: CORS });
      else await route.continue();
    });
  });
  await page.getByText(/· \d+ véhicules? ·/).waitFor();
  assert.equal(await page.getByText('Pas de données enregistrées').count(), 0);
  assert.ok(requests.filter((url) => url.includes('/v1/history?')).length <= 3);
  await close();
});

test('broken addresses give a page, not a crash', async () => {
  for (const path of ['/vehicle/abc', '/report/abc', '/line/none', '/stop/none', '/_sitemap', '/%ff']) {
    const { page, errors, text, close } = await open(path);
    await page.getByText(/n’existe|ne circule plus|n’est plus suivi/).first().waitFor();
    assert.doesNotMatch(await text(), /a rencontré une erreur/, path);
    assert.deepEqual(errors, [], path);
    await close();
  }
});

test('a link to a stop brings the map there', async () => {
  const { stops } = await fetch(`${API}/v1/search?q=gare`).then((response) => response.json());
  const { page, close } = await open(`/stop/${stops[0].id}`);
  const zoom = () => page.evaluate(() => JSON.parse(localStorage.getItem('navibee.preferences') ?? '{}').lastView?.zoom ?? 0);
  await until(async () => (await zoom()) > 14, 'the map stays far away');
  await close();
});

test('the exact position of the user is in no address', async () => {
  const { stops } = await fetch(`${API}/v1/search?q=gare`).then((response) => response.json());
  const geolocation = { latitude: Number(stops[0].lat.toFixed(3)) + 0.00037, longitude: Number(stops[0].lon.toFixed(3)) + 0.00041 };
  const { page, requests, close } = await open('/', undefined, { geolocation, permissions: ['geolocation'] });
  await page.getByRole('button', { name: 'Voir les bus autour de moi' }).click();
  await until(() => requests.some((url) => url.includes('/v1/stops?')), 'nearby stops');
  for (const url of requests.filter((item) => item.includes('bbox='))) {
    for (const value of new URL(url).searchParams.get('bbox').split(',')) assert.match(value, /^-?\d+(\.\d{1,2})?$/, url);
  }
  await close();
});

test('markup from the feed stays text and bad links do not open', async () => {
  const header = '<img src=x onerror="window.injected=1">';
  const alert = { id: 'x', header, description: header, url: 'javascript:window.injected=1', cause: 1, effect: 1, active: true, periods: [], routeIds: [], stopIds: [], tripIds: [] };
  const { page, close } = await open('/alerts/x', (target) => target.route(/\/v1\/alerts/, (route) => route.fulfill({ json: { feedTime: 1, items: [alert], nextCursor: null }, headers: CORS })));
  await page.getByText(header).first().waitFor();
  await page.getByText('Lire sur le site').click();
  assert.equal(await page.evaluate(() => window.injected), undefined);
  assert.equal(page.context().pages().length, 1);
  await close();
});

const newPassword = () => `Test-${Math.random().toString(36).slice(2)}-Bus`;

/** From the profile page, back on the profile page. */
async function register(page, email, password) {
  await page.getByRole('button', { name: 'Créer un compte' }).click();
  const field = (name) => page.getByLabel(name, { exact: true });
  await field('E-mail').fill(email);
  await field('Mot de passe').fill(password);
  await field('Pseudonyme').fill('Essai');
  await field('Date de naissance (JJ/MM/AAAA)').fill('24/05/1998');
  await page.getByRole('checkbox').click();
  await page.getByRole('button', { name: 'Créer mon compte' }).click();
  await page.getByText(email).first().waitFor();
}

test('an account leaves no secret in the browser', async () => {
  const { page, close } = await open('/profile');
  const password = newPassword();
  await register(page, 'e2e@example.test', password);
  const kept = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie]));
  assert.doesNotMatch(kept, /token|e2e@example\.test/i);
  assert.ok(!kept.includes(password));
  await close();
});

test('the live picture comes back after a cut', async () => {
  let blocked = false;
  let cut = () => {};
  const { page, close } = await open('/', (target) =>
    target.routeWebSocket(/\/v1\/live/, (socket) => {
      if (blocked) return void socket.close();
      const server = socket.connectToServer();
      cut = () => {
        server.close();
        socket.close();
      };
    }),
  );
  await page.getByText(/\d+ véhicules?/).first().waitFor();
  blocked = true;
  cut();
  await page.getByText('Connexion perdue, nouvel essai en cours').waitFor();
  blocked = false;
  await page.getByText('Connexion perdue, nouvel essai en cours').waitFor({ state: 'detached', timeout: 20_000 });
  await close();
});

test('a password change keeps this session, and a deletion asks for the password', async () => {
  const { page, close } = await open('/profile');
  const [first, second] = [newPassword(), newPassword()];
  await register(page, 'change@example.test', first);
  await page.getByText('Gérer mon compte').click();
  const current = (index) => page.getByLabel('Mot de passe actuel', { exact: true }).nth(index);
  const save = page.getByRole('button', { name: 'Enregistrer' }).nth(2);
  await page.getByLabel('Nouveau mot de passe', { exact: true }).fill(second);
  await current(1).fill('something-else');
  await save.click();
  await page.getByText('Mot de passe actuel incorrect.').waitFor();
  await current(1).fill(first);
  await save.click();
  await page.getByText(/Mot de passe changé/).waitFor();
  await page.getByText('Supprimer mon compte').click();
  const confirm = page.getByRole('button', { name: 'Supprimer définitivement' });
  assert.equal(await confirm.isDisabled(), true);
  await current(2).fill(first);
  await confirm.click();
  await page.getByText('Mot de passe actuel incorrect.').waitFor();
  await current(2).fill(second);
  await confirm.click();
  await current(2).waitFor({ state: 'detached' });
  const login = await fetch(`${API}/v1/auth/login`, { method: 'POST', body: JSON.stringify({ email: 'change@example.test', password: second }) });
  assert.equal(login.status, 401);
  await close();
});

const anyVehicle = async () => (await fetch(`${API}/v1/vehicles`).then((response) => response.json())).items.find((item) => !item.stale);

test('the pictures of the vehicles are real images, on the map and in the page', async () => {
  const { handle } = await anyVehicle();
  const pictures = new Map();
  const { errors, close } = await open(`/vehicle/${handle}`, (page) =>
    page.on('response', (response) => {
      const [, name] = /\/vehicles\/web\/((?:map-)?\w+)\./.exec(response.url()) ?? [];
      if (name) pictures.set(name, response.headers()['content-type']);
    }),
  );
  const arrived = (prefix) => [...pictures.keys()].some((name) => name.startsWith('map-') === prefix);
  await until(() => arrived(true) && arrived(false), 'the pictures');
  // A missing file is answered with the page of the app.
  assert.deepEqual([...new Set(pictures.values())], ['image/png']);
  assert.deepEqual(errors, []);
  await close();
});

test('the 3D view is downloaded on demand, tilts the map and lays it flat again', async () => {
  const { handle } = await anyVehicle();
  const { page, requests, errors, close } = await open(`/vehicle/${handle}`);
  await page.getByText(/^Vers /).first().waitFor();
  const scripts = () => requests.filter((url) => url.endsWith('.js')).length;
  await page.waitForTimeout(1500);
  const before = scripts();
  const button = page.getByRole('button', { name: 'Vue en 3D' });
  await button.click();
  await until(() => scripts() > before, 'the 3D code');
  await until(async () => (await button.getAttribute('aria-pressed')) === 'true', 'the 3D view');
  await page.waitForTimeout(1500);
  await button.click();
  await page.waitForTimeout(500);
  assert.deepEqual(errors, []);
  await close();
});

test('an unknown bus is named so, and a rider can tell its type', async () => {
  const { items } = await fetch(`${API}/v1/vehicles`).then((response) => response.json());
  let handle = null;
  for (const item of items) {
    const detail = await fetch(`${API}/v1/vehicles/${item.handle}`).then((response) => response.json());
    if (detail.kind === 'bus' && detail.body?.value === 'unknown') {
      handle = item.handle;
      break;
    }
  }
  assert.ok(handle);
  const { page, close } = await open(`/vehicle/${handle}`);
  await page.getByText('Type de bus non communiqué').waitFor();
  await page.getByRole('slider', { name: 'Fiche' }).press('ArrowUp');
  await page.getByText('Indiquer le type').click();
  await page.getByText('Bus articulé').click();
  await page.getByText(/Merci/).waitFor();
  const { body } = await fetch(`${API}/v1/vehicles/${handle}`).then((response) => response.json());
  assert.equal(body.value, 'articulated');
  await close();
});

test('an address is found, chosen, and is in no page or request address', async () => {
  const { page, requests, close } = await open('/search?pick=to');
  await page.getByRole('textbox').pressSequentially('rue de fer 12 nam', { delay: 15 });
  const found = page.getByText('Rue de Fer 12').first();
  await found.waitFor();
  assert.ok(requests.filter((url) => url.endsWith('/v1/geocode')).length <= 4, 'one request per pause, not per key');
  await found.click();
  await page.getByText(/Rue de Fer 12/).first().waitFor();
  for (const url of [...requests, page.url()]) assert.doesNotMatch(decodeURIComponent(url), /fer|50\.4\d{3}/i);
  await close();
});

test('a point of the map is named after the nearest address', async () => {
  const { page, requests, close } = await open('/', (target) =>
    target.addInitScript(() => localStorage.setItem('navibee.preferences', JSON.stringify({ welcomed: true, lastView: { center: { lat: 50.4669, lon: 4.8675 }, zoom: 14 } }))),
  );
  const sheet = page.getByRole('slider', { name: 'Fiche' });
  await sheet.press('ArrowUp');
  await sheet.press('ArrowUp');
  await page.getByText('Utiliser le centre de la carte').click();
  await page.getByText(/^Près de /).waitFor();
  await page.getByText('Aller ici').click();
  await page.getByText(/^Près de /).waitFor();
  for (const url of [...requests, page.url()]) assert.doesNotMatch(url, /50\.4669/);
  await close();
});

test('a failing address service leaves lines and stops', async () => {
  const { page, close } = await open('/search', (target) =>
    target.route(`${API}/v1/geocode`, (route) => route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: '' } }, headers: CORS })),
  );
  await page.getByRole('textbox').fill('gare');
  await page.getByText(/La recherche d’adresse ne répond pas/).waitFor();
  assert.ok((await page.getByText(/gare/i).count()) > 0);
  await close();
});

test('a zone is set with the keyboard, shows its coverage and plays its film', async () => {
  const { page, requests, errors, close } = await open('/zone', (target) =>
    target.addInitScript(() => localStorage.setItem('navibee.preferences', JSON.stringify({ welcomed: true, lastView: { center: { lat: 50.4669, lon: 4.8675 }, zoom: 14 } }))),
  );
  const radius = page.getByRole('slider', { name: 'Rayon' });
  await radius.focus();
  await radius.press('ArrowRight');
  await page.getByText('750 m').first().waitFor();
  await page.getByRole('radio', { name: '7 jours' }).click();
  await page.getByText(/% de la période enregistrée/).waitFor();
  await page.getByText(/^Bande hachurée/).first().waitFor();
  await page.getByText(/^Barre vide/).first().waitFor();
  await page.getByText(/^Données de démonstration. Ces chiffres sont fictifs/).waitFor();
  await page.getByText('Voir en tableau').last().click();
  await page.getByText('non enregistré').first().waitFor();
  await page.getByRole('radio', { name: 'Dates' }).click();
  const start = page.getByLabel('Du (JJ/MM/AAAA)');
  await start.fill('01/01/2020');
  await page.getByRole('button', { name: 'Voir cette période' }).click();
  await page.getByText(/remonte à 30 jours/).first().waitFor();
  await page.getByRole('radio', { name: '24 h' }).click();
  await page.getByText('Revoir le film').click();
  await page.getByRole('button', { name: 'Lire' }).click();
  await page.getByRole('button', { name: 'Pause' }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Vue en 3D' }).count(), 0);
  for (const url of [...requests, page.url()]) assert.doesNotMatch(url, /4\.8675/);
  assert.deepEqual(errors, []);
  await close();
});

const nearNamur = (target) =>
  target.addInitScript(() => localStorage.setItem('navibee.preferences', JSON.stringify({ welcomed: true, lastView: { center: { lat: 50.4669, lon: 4.8675 }, zoom: 14 } })));

test('the circle and the hours shown are those the server counted, for one request', async () => {
  let answer = null;
  let asked = 0;
  const { page, errors, close } = await open('/zone', async (target) => {
    await nearNamur(target);
    await target.route(`${API}/v1/history/zone`, async (route) => {
      if (route.request().method() === 'OPTIONS') return route.continue();
      asked++;
      const response = await route.fetch();
      answer = await response.json();
      await route.fulfill({ response, json: answer });
    });
  });
  await page.getByText(/^Cercle de 500 m, du .* arrondis pour protéger/).waitFor();
  const { center } = answer.zone;
  await page.waitForTimeout(1500);
  assert.equal(asked, 1, 'the rounded circle is not asked for again');
  await page.getByText('Revoir le film').click();
  const film = await page.waitForRequest((request) => request.url().endsWith('/v1/history/zone/frames') && request.method() === 'POST');
  assert.deepEqual(film.postDataJSON().center, center);
  assert.deepEqual(errors, []);
  await close();
});

test('a zone with hardly any bus says fewer than 5, never zero', async () => {
  const { page, text, close } = await open('/zone', async (target) => {
    await nearNamur(target);
    await target.route(`${API}/v1/history/zone`, async (route) => {
      if (route.request().method() === 'OPTIONS') return route.continue();
      const response = await route.fetch();
      const json = await response.json();
      const hours = json.vehiclesPerHour.map((item) => ({ ...item, count: item.hour === 8 ? 10 : null, medianDelay: null }));
      await route.fulfill({ response, json: { ...json, passages: 10, medianDelay: null, vehiclesPerHour: hours } });
    });
  });
  await page.getByText('Environ 10 passages').waitFor();
  await page.getByText(/^Point : moins de 5 passages/).first().waitFor();
  await page.getByText('Voir en tableau').first().click();
  await page.getByText('moins de 5', { exact: true }).first().waitFor();
  assert.doesNotMatch(await text(), /(^|\s)0 passage/);
  await close();
});

const filmMode = (film) => async (target) => {
  await nearNamur(target);
  await target.route(`${API}/v1/history/range`, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), film } });
  });
};

test('without zone films, the past stays and the button of the film goes', async () => {
  const { page, close } = await open('/zone', filmMode('general'));
  await page.getByText(/^Environ .* passages/).waitFor();
  assert.equal(await page.getByText('Revoir le film').count(), 0);
  await page.goto(`${base}/film`);
  await page.getByText(/ne montre pas le film d’une zone/).waitFor();
  await page.goto(base);
  await page.getByRole('button', { name: 'Passé', exact: true }).click();
  await page.getByRole('button', { name: 'Lire' }).waitFor();
  await close();
});

test('without any film, nothing leads to a player and the figures stay', async () => {
  const { page, requests, errors, close } = await open('/', filmMode('none'));
  await page.getByText(/\d+ véhicules?/).first().waitFor();
  await until(() => requests.some((url) => url.endsWith('/v1/history/range')), 'the mode of the film');
  await page.waitForTimeout(500);
  assert.equal(await page.getByRole('button', { name: 'Passé', exact: true }).count(), 0);
  const { items } = await fetch(`${API}/v1/routes`).then((response) => response.json());
  await page.goto(`${base}/line/${items[0].id}`);
  await page.getByText(/Suivre/).first().waitFor();
  assert.equal(await page.getByText('Revoir la ligne dans le passé').count(), 0);
  await page.goto(`${base}/past`);
  await page.getByText(/ne montre pas les positions passées/).waitFor();
  assert.ok(!requests.some((url) => url.includes('/v1/history?')), 'no position is asked for');
  await page.getByRole('button', { name: 'Observer une zone' }).click();
  await page.getByText(/^Environ .* passages/).waitFor();
  assert.equal(await page.getByText('Revoir le film').count(), 0);
  assert.deepEqual(errors, []);
  await close();
});

const refusing = (status, code, times, retryAfter, log) => async (target) => {
  await nearNamur(target);
  await target.route(`${API}/v1/history/zone`, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.continue();
    log.push(Date.now());
    if (log.length > times) return route.continue();
    await route.fulfill({ status, json: { error: { code, message: '' } }, headers: { ...CORS, ...(retryAfter ? { 'retry-after': String(retryAfter) } : null) } });
  });
};

test('a busy server is asked again after an increasing wait, and the page says so', async () => {
  const log = [];
  const { page, close } = await open('/zone', refusing(503, 'unavailable', 2, 1, log));
  await page.getByText(/L’app réessaie toute seule/).waitFor();
  await page.getByText(/^Environ .* passages/).waitFor();
  assert.equal(log.length, 3);
  assert.ok(log[1] - log[0] >= 1_400, 'the wait of the server');
  assert.ok(log[2] - log[1] > log[1] - log[0], 'a longer wait');
  await close();
});

test('the app stops asking a server that stays busy, and never insists after a 429', async () => {
  const [busy, limited] = [[], []];
  const first = await open('/zone', refusing(503, 'unavailable', 99, null, busy));
  await first.page.getByText(/n’a pas pu répondre/).waitFor({ timeout: 15_000 });
  assert.equal(busy.length, 4);
  await first.page.getByText('Réessayer').first().waitFor();
  await first.close();
  const second = await open('/zone', refusing(429, 'rate_limited', 99, 3, limited));
  await second.page.getByText(/Trop de demandes.*3 secondes/).waitFor();
  await second.page.waitForTimeout(5_000);
  assert.equal(limited.length, 1);
  await second.close();
});

test('the dashboard is labelled as a demonstration and keeps a new order', async () => {
  const { page, close } = await open('/profile');
  await register(page, 'board@example.test', newPassword());
  await page.getByText('Mon tableau').first().click();
  await page.getByText(/^Données de démonstration. Ces chiffres sont fictifs/).waitFor();
  await page.getByRole('button', { name: 'Modifier' }).click();
  await page.getByText('Ajouter un bloc').first().waitFor();
  const saved = page.waitForRequest((request) => request.method() === 'PUT' && request.url().endsWith('/v1/me/dashboard'));
  await page.getByRole('button', { name: /Descendre/ }).first().click();
  assert.ok((await saved).postDataJSON().widgets.length > 1);
  await close();
});

test('signed out, the dashboard explains itself', async () => {
  const { page, close } = await open('/board');
  await page.getByText(/Le tableau demande un compte/).waitFor();
  await close();
});

test('an older server hides or explains what it does not know', async () => {
  const missing = (route) => route.fulfill({ status: 404, json: { error: { code: 'not_found', message: '' } }, headers: CORS });
  const old = async (target) => {
    await target.route(/\/v1\/(geocode|history\/zone|me\/(zones|commutes|dashboard)|reports\/body)/, missing);
  };
  const search = await open('/search', old);
  await search.page.getByRole('textbox').fill('gare');
  await search.page.getByText('Arrêts').first().waitFor();
  assert.equal(await search.page.getByText('Adresses et lieux').count(), 0);
  assert.deepEqual(search.errors, []);
  await search.close();
  const zone = await open('/zone', old);
  await zone.page.getByText(/ne propose pas encore/).first().waitFor();
  assert.deepEqual(zone.errors, []);
  await zone.close();
});

test('recorded positions are said to be approximate', async () => {
  const { page, close } = await open('/past');
  await page.getByText(/100 m près/).waitFor();
  await close();
});
