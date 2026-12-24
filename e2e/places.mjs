import assert from 'node:assert/strict';
import { test } from 'node:test';
import { API, CORS, open } from './support.mjs';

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
