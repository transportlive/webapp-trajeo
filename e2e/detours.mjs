import assert from 'node:assert/strict';
import { test } from 'node:test';
import { API, CORS, open, until } from './support.mjs';

const detours = async (query = '') => (await fetch(`${API}/v1/detours${query}`).then((response) => response.json())).detours;
const inState = async (state) => (await detours()).find((detour) => detour.state === state);

test('the list leads to a detour, to its stop and to its line', async () => {
  const { page, errors, text, close } = await open('/detours');
  await page.getByRole('button', { name: /^Déviation observée/ }).first().click();
  await page.waitForURL(/\/detour\/mock-detour-0$/);
  await page.getByText(/^Depuis .*, 5 bus$/).filter({ visible: true }).waitFor();
  const shown = await text();
  for (const words of ['Plusieurs véhicules ont suivi le même autre chemin', 'Arrêts probablement non desservis', 'Partie non suivie', 'approximatif']) assert.ok(shown.includes(words), words);
  const [stop] = (await inState('active')).stops;
  await page.getByRole('button', { name: new RegExp(stop.name) }).filter({ visible: true }).first().click();
  await page.getByText(/cet arrêt n’est probablement pas desservi par la ligne/).filter({ visible: true }).waitFor();
  assert.deepEqual(errors, []);
  await close();
});

test('the page of a line marks the stops, and tells when all is normal again', async () => {
  const [active, over] = [await inState('active'), await inState('over')];
  const first = await open(`/line/${encodeURIComponent(active.ways[0].lines[0].routeId)}`);
  await first.page.getByRole('button', { name: /^Déviation observée/ }).waitFor();
  // Only one direction of the line is concerned.
  await first.page.getByRole('radio', { name: new RegExp(active.ways[0].lines[0].headsign.split(' (')[0]) }).click();
  await first.page.getByText('probablement non desservi').first().waitFor();
  assert.deepEqual(first.errors, []);
  await first.close();
  const second = await open(`/line/${encodeURIComponent(over.ways[0].lines[0].routeId)}`);
  await second.page.getByRole('button', { name: /^Retour à la normale/ }).waitFor();
  assert.equal(await second.page.getByText('probablement non desservi').count(), 0);
  await second.close();
});

test('the map asks for detours only while they are wanted', async () => {
  const asked = (requests) => requests.filter((url) => /\/v1\/detours\?.*bbox=/.test(url)).length;
  const view = { center: { lat: 50.4669, lon: 4.8675 }, zoom: 13 };
  const start = (showDetours) => (target) => target.addInitScript((value) => localStorage.setItem('navibee.preferences', value), JSON.stringify({ welcomed: true, lastView: view, showDetours }));
  const on = await open('/', start(true));
  await until(async () => asked(on.requests) > 0, 'a request for the detours around');
  await on.close();
  const off = await open('/', start(false));
  await until(async () => off.requests.some((url) => /\/v1\/stops\?/.test(url)), 'the stops around');
  await off.page.waitForTimeout(500);
  assert.equal(asked(off.requests), 0);
  await off.close();
});

test('a detour that is gone, or a server that knows none, is no failure', async () => {
  const gone = await open('/detour/nothing');
  await gone.page.getByText('Cette déviation n’est plus signalée.').waitFor();
  await gone.close();
  const active = await inState('active');
  const older = await open(`/line/${encodeURIComponent(active.ways[0].lines[0].routeId)}`, (target) =>
    target.route(`${API}/v1/detours**`, (route) => route.fulfill({ status: 404, json: { error: { code: 'not_found', message: '' } }, headers: CORS })),
  );
  await older.page.getByText('Parcours').first().waitFor();
  assert.equal(await older.page.getByText(/^Déviation observée/).count(), 0);
  assert.deepEqual(older.errors, []);
  await older.close();
});
