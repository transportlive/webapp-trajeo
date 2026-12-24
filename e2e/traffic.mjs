import assert from 'node:assert/strict';
import { test } from 'node:test';
import { API, CORS, nearNamur, open, until } from './support.mjs';

const name = 'Trafic (bêta)';
const switchOn = async (page) => {
  await page.getByRole('button', { name: 'Calques' }).click();
  await page.getByRole('switch', { name }).click();
};

/** One long street across the map, and nothing else to touch. */
async function oneLongStreet(target) {
  await target.route(/\/v1\/stops\?/, (route) => route.fulfill({ json: { items: [], truncated: false }, headers: CORS }));
  await target.routeWebSocket(/\/v1\/live/, () => {});
  await target.route(/\/v1\/traffic\?/, (route) => {
    const item = { id: 1, state: 'jammed', line: 'cy_sH_ip\\?_vJ', ratio: 3, trips: 4, minutes: 15, reference: 'usual', from: 'Gare', to: 'Pont' };
    return route.fulfill({ json: { time: Math.floor(Date.now() / 1000), demo: false, windowMinutes: 20, area: { servedMeters: 9000, freeMeters: 0, slowMeters: 0, jammedMeters: 900 }, items: [item] }, headers: CORS });
  });
}

test('the traffic layer is off, is asked for once switched on, and is remembered', async () => {
  // Written once only: the reload must find what the app stored.
  const { page, errors, requests, close } = await open('/', (target) =>
    target.addInitScript(() => {
      const view = { center: { lat: 50.4669, lon: 4.8675 }, zoom: 14 };
      if (!localStorage.getItem('navibee.preferences')) localStorage.setItem('navibee.preferences', JSON.stringify({ welcomed: true, lastView: view }));
    }),
  );
  await page.getByRole('button', { name: 'Calques' }).waitFor();
  assert.equal(requests.filter((url) => url.includes('/v1/traffic')).length, 0);
  await switchOn(page);
  await page.getByText(/Démonstration · Mis à jour à/).first().waitFor();
  await page.getByText(/^Rue sans couleur\s: inconnu$/).waitFor();
  await Promise.all([page.waitForRequest(/\/v1\/traffic\?bbox=/), page.reload()]);
  assert.deepEqual(errors, []);
  await close();
});

test('the slowed streets can be read, with what the layer cannot say', async () => {
  const { page, errors, text, close } = await open('/', nearNamur);
  await switchOn(page);
  await page.getByRole('button', { name: 'Rues ralenties et explications' }).click();
  await page.waitForURL(/\/traffic$/);
  const street = page.getByRole('button', { name: /^De .* à .*(Ralenti|Bouché)\s: les bus mettent .* fois plus de temps/ }).first();
  await street.click();
  assert.match(await text(), /pas des voitures/);
  assert.match(await text(), /État connu pour/);
  assert.deepEqual(errors, []);
  await close();
});

test('a touched street opens its sheet', async () => {
  const { page, close } = await open('/', async (target) => {
    await nearNamur(target);
    await oneLongStreet(target);
  });
  await switchOn(page);
  await page.getByText(/Mis à jour à/).first().waitFor();
  await page.getByRole('button', { name: 'Fermer' }).click();
  await page.mouse.click(195, 422);
  await page.getByText('Trafic à cet endroit').waitFor();
  await page.getByText(/^Bouché\s: les bus mettent environ 3 fois plus de temps que d’habitude, d’après 4 bus en 15 min$/).waitFor();
  await close();
});

test('the switch, the legend and the sheet work over the detours, with the panel hidden', async () => {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    const { page, errors, requests, close } = await open('/', async (target) => {
      await target.addInitScript(() => {
        const view = { center: { lat: 50.4669, lon: 4.8675 }, zoom: 14 };
        localStorage.setItem('navibee.preferences', JSON.stringify({ welcomed: true, lastView: view, showDetours: true, panelHidden: true }));
      });
      await oneLongStreet(target);
    }, { viewport });
    const show = page.getByRole('button', { name: 'Afficher le panneau' });
    await show.waitFor();
    await switchOn(page);
    assert.ok(await page.getByRole('switch', { name: 'Déviations' }).isChecked());
    await page.getByText(/^Rue sans couleur\s: inconnu$/).waitFor();
    assert.ok(requests.some((url) => /\/v1\/detours\?.*bbox=/.test(url)));
    await page.getByRole('button', { name: 'Fermer' }).click();
    const box = await page.locator('canvas.maplibregl-canvas').boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    // The sheet brings the panel back for that time only.
    await page.getByText('Trafic à cet endroit').waitFor();
    await page.getByRole('button', { name: 'Masquer le panneau' }).waitFor();
    await page.getByRole('button', { name: 'Fermer' }).first().click();
    await show.waitFor();
    assert.deepEqual(errors, []);
    await close();
  }
});

// Off, or only learning: the server says the same of both. An older one says nothing.
test('a server that does not offer the layer leaves no trace of it, even to who had switched it on', async () => {
  for (const trafficEnabled of [false, undefined]) {
    for (const path of ['/', '/traffic']) {
      const { page, errors, requests, text, close } = await open(path, async (target) => {
        await target.addInitScript(() => {
          const view = { center: { lat: 50.4669, lon: 4.8675 }, zoom: 14 };
          localStorage.setItem('navibee.preferences', JSON.stringify({ welcomed: true, lastView: view, showTraffic: true }));
        });
        await target.route(`${API}/v1/config`, async (route) => {
          const response = await route.fetch();
          await route.fulfill({ response, json: { ...(await response.json()), trafficEnabled } });
        });
      });
      const seen = [];
      await page.getByRole('button', { name: 'Calques' }).waitFor();
      await page.waitForURL((url) => url.pathname === '/');
      // The stops of the view are asked for at the same moment as the traffic would be.
      await until(() => requests.some((url) => url.includes('/v1/stops?')), 'the content of the map');
      seen.push(await text());
      await page.getByRole('button', { name: 'Calques' }).click();
      await page.getByRole('switch', { name: 'Arrêts' }).waitFor();
      seen.push(await text(), await page.locator('#root').innerHTML());
      for (const shown of seen) assert.doesNotMatch(shown, /trafic|traffic/i);
      assert.deepEqual(requests.filter((url) => /\/v1\/traffic/.test(url)), []);
      assert.deepEqual(errors, []);
      await close();
    }
  }
});

test('an empty layer says why', async () => {
  const far = await open('/');
  await switchOn(far.page);
  await far.page.getByRole('button', { name: 'Fermer' }).click();
  await far.page.getByText('Rapprochez la carte pour voir le trafic.').waitFor();
  assert.equal(far.requests.filter((url) => url.includes('/v1/traffic')).length, 0);
  await far.close();
});
