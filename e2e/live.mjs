import assert from 'node:assert/strict';
import { test } from 'node:test';
import { API, CORS, anyVehicle, feedMode, open, until } from './support.mjs';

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

test('a carrier read rarely says so on the map, and only when it is live', async () => {
  const at = (mode, seconds) => (page) =>
    page.route(`${API}/v1/config`, async (route) => {
      const response = await route.fetch();
      const config = await response.json();
      await route.fulfill({ response, json: { ...config, feedMode: mode, refresh: config.refresh.map((pace) => ({ ...pace, positionsSeconds: pace.carrierId === 'tec' ? seconds : 15 })) } });
    });
  for (const [mode, seconds, count] of [['live', 300, 1], ['live', 60, 0], ['replay', 300, 0]]) {
    const { page, errors, close } = await open('/', at(mode, seconds));
    await page.getByText(/véhicules? (en direct|affichés?)$/).first().waitFor();
    const notice = page.getByText(/^Positions rares \(.+\)\s: environ toutes les 5 minutes\.$/);
    if (count) await notice.waitFor();
    assert.equal(await page.getByText(/Positions rares/).count(), count);
    assert.deepEqual(errors, []);
    await close();
  }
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

test('broken addresses give a page, not a crash', async () => {
  for (const path of ['/vehicle/abc', '/report/abc', '/line/none', '/stop/none', '/_sitemap', '/%ff']) {
    const { page, errors, text, close } = await open(path);
    await page.getByText(/n’existe|ne circule plus|n’est plus suivi/).first().waitFor();
    assert.doesNotMatch(await text(), /a rencontré une erreur/, path);
    assert.deepEqual(errors, [], path);
    await close();
  }
});

// decode-uri-component 0.2.2, shipped by expo-router, takes 8 seconds on a third of this: the exception
// of tools/check-advisories.mjs holds as long as the app does not decode its addresses with it.
// This one, three times longer, would hold the page for minutes: a slow machine still tells the two apart.
test('a link made to block the decoding opens like another', async () => {
  const { page, errors, close } = await open(`/stop/none?name=${'%ff'.repeat(3000)}`);
  await page.getByText(/n’existe/).first().waitFor({ timeout: 30_000 });
  assert.deepEqual(errors, []);
  await close();
});

test('a link to a stop brings the map there', async () => {
  const { stops } = await fetch(`${API}/v1/search?q=gare`).then((response) => response.json());
  const { page, close } = await open(`/stop/${stops[0].id}`);
  const zoom = () => page.evaluate(() => JSON.parse(localStorage.getItem('trajeo.preferences') ?? '{}').lastView?.zoom ?? 0);
  await until(async () => (await zoom()) > 14, 'the map stays far away');
  await close();
});

test('the exact position of the user is in no address', async () => {
  const { stops } = await fetch(`${API}/v1/search?q=gare`).then((response) => response.json());
  const geolocation = { latitude: Number(stops[0].lat.toFixed(3)) + 0.00037, longitude: Number(stops[0].lon.toFixed(3)) + 0.00041 };
  const { page, requests, close } = await open('/', undefined, { geolocation, permissions: ['geolocation'] });
  await page.getByRole('button', { name: 'Voir autour de moi' }).click();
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

test('a link brings the map close to its vehicle or stop, even when the map is slow to load', async () => {
  const { handle } = await anyVehicle();
  const stop = (await fetch(`${API}/v1/search?q=namur`).then((response) => response.json())).stops[0];
  for (const [path, zoom] of [[`/vehicle/${handle}`, 14], [`/stop/${encodeURIComponent(stop.id)}`, 15.5]]) {
    const { page, close } = await open(path, async (target) => {
      // The library arrives after the vehicles, and the area of the server last.
      await target.route(/maplibre[^/]*\.js/, async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 1_500));
        await route.continue();
      });
      await target.route(`${API}/v1/config`, async (route) => {
        const response = await route.fetch();
        const json = await response.json();
        await new Promise((resolve) => setTimeout(resolve, 2_500));
        await route.fulfill({ response, json: { ...json, map: { ...json.map, bounds: [2, 49, 7, 52] } } });
      });
    });
    const shown = () => page.evaluate(() => JSON.parse(localStorage.getItem('trajeo.preferences') ?? '{}').lastView?.zoom ?? 0);
    await until(async () => (await shown()) >= zoom, `${path} stays far away`);
    await page.waitForTimeout(2_000);
    assert.ok((await shown()) >= zoom, `${path} went back to the country`);
    await close();
  }
});
