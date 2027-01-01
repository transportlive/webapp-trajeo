import assert from 'node:assert/strict';
import { test } from 'node:test';
import { API, CORS, open, until } from './support.mjs';

const at = (lat, lon, zoom) => (page) =>
  page.addInitScript((view) => {
    if (!localStorage.getItem('trajeo.preferences')) localStorage.setItem('trajeo.preferences', JSON.stringify({ welcomed: true, lastView: view }));
  }, { center: { lat, lon }, zoom });
const inBrussels = at(50.8455, 4.3571, 13);
const vehiclesOf = async (query) => (await fetch(`${API}/v1/vehicles?${query}`).then((response) => response.json())).items;
const shownVehicles = async (page) => Number(/(\d[\d\s]*) véhicules? affich/.exec(await page.locator('#root').innerText())?.[1].replace(/\s/g, '') ?? NaN);

test('the first view is the country, and the filter reaches the server and survives a reload', async () => {
  const sent = [];
  const { page, errors, close } = await open('/', async (target) => {
    await inBrussels(target);
    target.on('websocket', (socket) => socket.on('framesent', ({ payload }) => sent.push(String(payload))));
  });
  await until(async () => (await shownVehicles(page)) > 1, 'vehicles of several carriers');
  assert.ok(sent.every((text) => !text.includes('carriers')));
  await page.getByRole('button', { name: 'Filtrer par transporteur ou moyen de transport' }).click();
  await page.getByRole('button', { name: 'STIB-MIVB', exact: true }).click();
  await page.getByRole('button', { name: 'Métro', exact: true }).click();
  await until(() => sent.some((text) => text.includes('"carriers":["stib"]') && text.includes('"kinds":["metro"]')), 'filter in the subscription');
  await page.reload();
  await page.getByText('2 filtres').waitFor();
  assert.ok(sent.at(-1).includes('"carriers":["stib"]'));
  await page.getByRole('button', { name: 'Tout afficher' }).click();
  await until(() => !sent.at(-1).includes('carriers'), 'filter removed');
  assert.deepEqual(errors, []);
  await close();

  const first = await open('/', (target) => target.on('websocket', (socket) => socket.on('framesent', ({ payload }) => sent.push(String(payload)))));
  await until(async () => (await shownVehicles(first.page)) > 100, 'vehicles of the whole country');
  const { bbox } = JSON.parse(sent.at(-1));
  assert.ok(bbox[0] < 2.6 && bbox[1] < 49.6 && bbox[2] > 6.3 && bbox[3] > 51.4, `Belgium is in view: ${bbox}`);
  await first.close();
});

test('an estimated train says so, without speed nor "at stop"', async () => {
  const [train] = await vehiclesOf('kinds=train');
  assert.equal(train.estimated, true);
  const { page, text, errors, close } = await open(`/vehicle/${train.handle}`, inBrussels);
  await page.getByText('Position estimée d’après l’horaire et le retard annoncé.').waitFor();
  const sheet = await text();
  assert.match(sheet, /SNCB/);
  assert.doesNotMatch(sheet, /km\/h|à l’arrêt|Type de bus/);
  assert.deepEqual(errors, []);
  await close();
});

test('a carrier that takes no report offers none', async () => {
  const [tram] = await vehiclesOf('carriers=delijn');
  const { page, close } = await open(`/vehicle/${tram.handle}`, inBrussels);
  await page.getByText('Position estimée d’après l’horaire et le retard annoncé.').waitFor();
  assert.equal(await page.getByRole('button', { name: 'Signaler' }).count(), 0);
  await close();
});

test('a station shows tracks and where the times come from', async () => {
  const { page, close } = await open('/stop/sncb:Snamur', inBrussels);
  await page.getByText(/^Voie \d/).first().waitFor();
  await page.getByText(/heure annoncée par SNCB/).first().waitFor();
  await close();
});

test('a trip changes networks, and sends to the ticket of each', async () => {
  const asked = [];
  const { page, errors, close } = await open('/search?pick=from', async (target) => {
    await inBrussels(target);
    target.on('request', (request) => request.url().endsWith('/v1/plan') && request.method() === 'POST' && asked.push(request.postDataJSON()));
  });
  await page.getByRole('textbox').fill('namur');
  await page.getByRole('button', { name: /^Namur, transporteur SNCB/ }).click();
  await page.getByRole('button', { name: /^Destination/ }).click();
  await page.getByRole('textbox').last().fill('schuman');
  await page.getByRole('button', { name: /^Schuman, transporteur STIB/ }).click();
  await page.getByRole('button', { name: 'Voir les trajets' }).click();
  await page.getByRole('button', { name: /Train SNCB Ligne IC.*Métro STIB Ligne 1/ }).first().click();
  await page.getByText(/^Voie \d/).first().waitFor();
  await page.getByText(/Un titre de transport par transporteur/).waitFor();
  assert.ok(!('carriers' in asked[0]), 'no choice, nothing sent');
  await page.goto(page.url().replace(/\/itinerary.*/, '/tickets?carriers=sncb,stib'));
  await page.getByRole('button', { name: 'Site officiel SNCB' }).waitFor();
  await page.getByRole('button', { name: 'Site officiel STIB' }).waitFor();
  assert.doesNotMatch(await page.locator('#root').innerText(), /€/);
  assert.deepEqual(errors, []);
  await close();
});

const changed = (path, change) => (target) =>
  target.route(`${API}${path}`, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ status: 200, headers: CORS, json: change(await response.json()) });
  });

test('a station has one filter per name of line, whatever the number of routes behind it', async () => {
  const { page, close } = await open('/stop/sncb:Snamur', async (target) => {
    await inBrussels(target);
    await changed('/v1/stops/sncb%3ASnamur', (detail) => {
      const [route] = detail.routes.filter(({ shortName }) => shortName === 'IC');
      const more = ['IC', 'IC', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'L'].map((shortName, index) => ({ ...route, id: `sncb:x${index}`, shortName, longName: `A -- ${index}` }));
      return { ...detail, routes: [...detail.routes, ...more] };
    })(target);
  });
  const toggle = page.getByRole('button', { name: 'Filtrer par ligne', exact: true });
  const chips = page.getByRole('button', { name: /^Filtrer par ligne : / });
  // The departures come first: on a phone the first one shows without scrolling, above the tabs.
  await toggle.waitFor();
  assert.equal(await chips.count(), 0);
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
  const departure = await page.getByRole('button', { name: /^Ligne .*, vers/ }).first().boundingBox();
  const tabs = await page.getByRole('tab').first().boundingBox();
  assert.ok(departure.y + departure.height <= tabs.y, `the first departure ends at ${departure.y + departure.height}, the tabs start at ${tabs.y}`);
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
  assert.equal(await chips.count(), 6);
  await page.getByRole('button', { name: /^Voir toutes les lignes/ }).click();
  assert.ok((await chips.count()) >= 8);
  const intercity = page.getByRole('button', { name: /^Filtrer par ligne : Ligne IC/ });
  assert.equal(await intercity.count(), 1);
  await intercity.click();
  await page.getByRole('button', { name: /^Ligne IC, vers/ }).first().waitFor();
  assert.equal(await page.getByRole('button', { name: /^Ligne (?!IC)[^,]+, vers/ }).count(), 0);
  // Folded again, the chosen line stays, to take it off.
  assert.equal(await chips.count(), 1);
  await toggle.click();
  await page.getByRole('button', { name: /^Filtrer par ligne : Ligne S6/ }).click();
  await page.getByText(/pas dans les prochains passages/).waitFor();
  await close();
});

test('a fifth carrier appears without a change of the app', async () => {
  const fifth = {
    id: 'valbus', name: 'Val Bus', shortName: 'VAL', color: null, textColor: null, region: 'Hautes Fagnes', kinds: ['bus'], website: 'https://example.org', languages: ['fr'],
    capabilities: { positions: 'measured', delays: false, alerts: false, crowding: true, body: true }, attribution: { text: 'Source: Val Bus', url: 'https://example.org', license: 'CC0' }, available: true,
  };
  const prepare = changed('/v1/carriers', ({ items }) => ({ items: [...items, fifth] }));
  const { page, errors, close } = await open('/', async (target) => {
    await inBrussels(target);
    await prepare(target);
  });
  await page.getByRole('button', { name: 'Filtrer par transporteur ou moyen de transport' }).click();
  await page.getByRole('button', { name: 'Val Bus', exact: true }).waitFor();
  await page.goto(new URL('/tickets', page.url()).href);
  await page.getByRole('button', { name: 'Site officiel VAL' }).waitFor();
  assert.deepEqual(errors, []);
  await close();
});

test('a silent carrier is named, and the others are not', async () => {
  const silent = changed('/v1/carriers/sncb', (status) => ({ ...status, vehicles: 0, feeds: status.feeds.map((feed) => ({ ...feed, feedTime: feed.feedTime - 2400, fresh: false })) }));
  const { page, close } = await open('/network', silent);
  await page.getByText(/aucune donnée reçue depuis/).waitFor();
  assert.equal(await page.getByText(/aucune donnée reçue/).count(), 1);
  await close();
});
