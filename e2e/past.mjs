import assert from 'node:assert/strict';
import { test } from 'node:test';
import { API, CORS, base, nearNamur, open, until } from './support.mjs';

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
  await page.getByText(/^Point\s: moins de 5 passages/).first().waitFor();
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

test('recorded positions are said to be approximate', async () => {
  const { page, close } = await open('/past');
  await page.getByText(/100 m près/).waitFor();
  await close();
});
