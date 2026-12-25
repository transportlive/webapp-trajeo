import assert from 'node:assert/strict';
import { test } from 'node:test';
import { API, goTo, newPassword, open, register, until } from './support.mjs';

const TV = { viewport: { width: 1920, height: 1080 } };

/** From the profile page to the form of a saved board, with one stop. */
async function makeBoard(page, name) {
  await page.getByRole('button', { name: /^Mes écrans/ }).click();
  await page.getByRole('button', { name: 'Nouvel écran de départs' }).click();
  await page.getByLabel('Nom de l’écran', { exact: true }).fill(name);
  await page.getByRole('button', { name: 'Ajouter un arrêt' }).click();
  await page.getByRole('searchbox').or(page.getByRole('textbox')).last().fill('namur gare');
  await page.getByRole('button', { name: /namur gare/i }).first().click();
  await page.getByRole('button', { name: /^Retirer .*gare/i }).waitFor();
  await page.getByRole('button', { name: 'Créer l’écran' }).click();
  await page.getByRole('button', { name: 'Créer le lien' }).waitFor();
}

async function makeLink(page) {
  await page.getByRole('button', { name: /^(Créer|Remplacer) le lien$/ }).click();
  const link = page.getByText(/\/display#dsp_[\w-]{43}$/);
  return link.innerText();
}

test('a merchant makes a screen, a television shows it without the account, and the link is cut', async () => {
  const { page, errors, requests, close } = await open('/profile');
  await register(page, 'shop@example.test', newPassword());
  assert.equal(await page.getByRole('button', { name: /^Mes écrans/ }).count(), 0, 'an ordinary account has no screens');
  await page.getByText('Gérer mon compte').click();
  await page.getByRole('button', { name: /^Type de compte/ }).click();
  await page.getByRole('button', { name: 'Passer en compte commerçant' }).click();
  await page.getByText('Compte commerçant').first().waitFor();
  await makeBoard(page, 'Boulangerie');
  const address = await makeLink(page);
  const secret = address.split('#')[1];
  const kept = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie, location.href, history.state]));
  assert.ok(!kept.includes('dsp_'));

  const [, path] = address.match(/^https?:\/\/[^/]+(\/.*)$/);
  const tv = await open(path, undefined, TV);
  await tv.page.getByText('Boulangerie').waitFor();
  await tv.page.getByText(/^\d\d:\d\d$/).first().waitFor();
  // No session, no menu, no button: nothing to touch.
  assert.equal(await tv.page.getByRole('button').count(), 0);
  // Headers carry it. No address does, neither the page nor the API.
  assert.ok(![...requests, ...tv.requests].some((url) => url.includes(secret)));
  assert.ok(!tv.requests.some((url) => /\/v1\/(me|session|auth)/.test(url)));

  // The map does not run behind the board, nor the account: only what the board needs is asked for.
  const asked = new Set(tv.requests.filter((url) => url.startsWith(API)).map((url) => new URL(url).pathname));
  assert.deepEqual([...asked].sort(), ['/v1/carriers', '/v1/config', '/v1/display', '/v1/names']);
  // A cut of the network keeps the departures.
  await tv.page.route(`${API}/v1/display`, (route) => route.abort());
  await tv.page.waitForTimeout(500);
  await tv.page.getByText('Boulangerie').waitFor();
  await tv.page.unroute(`${API}/v1/display`);

  await page.getByRole('button', { name: 'Couper le lien' }).click();
  await page.getByText('Lien coupé.').waitFor();
  await tv.page.getByText('Cet affichage est arrêté').waitFor({ timeout: 40_000 });
  assert.equal(await tv.page.getByText('Boulangerie').count(), 0);
  assert.deepEqual([...errors, ...tv.errors], []);
  await tv.close();
  await close();
});

test('a television says that its data is old, then goes on with the timetable', async () => {
  const { page, close } = await open('/profile');
  await register(page, 'shop2@example.test', newPassword());
  await goTo(page, '/account/kind');
  await page.getByRole('button', { name: 'Passer en compte commerçant' }).click();
  await makeBoard(page, 'Vitrine');
  const path = (await makeLink(page)).replace(/^https?:\/\/[^/]+/, '');
  const tv = await open('/display', (target) => target.clock.install(), TV);
  await tv.page.getByText(/Ce lien est incomplet/).waitFor();
  await tv.page.evaluate((hash) => (location.hash = hash), path.split('#')[1]);
  await tv.page.getByText('Vitrine').waitFor();
  await tv.page.route(`${API}/**`, (route) => route.abort());
  await tv.page.clock.runFor(100_000);
  await tv.page.getByText(/Sans réseau\s: données de/).waitFor();
  await tv.page.clock.runFor(300_000);
  await tv.page.getByText(/horaires prévus, sans temps réel/).waitFor();
  await tv.page.unroute(`${API}/**`);
  // In small steps: the answer needs real time, and a question is given up after 12 seconds of this clock.
  await until(async () => {
    await tv.page.clock.runFor(5_000);
    return (await tv.page.getByText(/Sans réseau/).count()) === 0;
  }, 'back on the network');
  await tv.close();
  await close();
});

/** Real names of lines, as long as they come. At 1920 by 1080 each can be read whole. */
test('a watch on a television never cuts the name of a line', async () => {
  const names = ['Mille - Hamme-Mille - Grez-Doiceau - Wavre', 'Van Zuylen - Assebroek - Station - Gevangenis - Sint-Andries', 'Namur - Jambes'];
  const lines = names.map((longName, index) => ({ id: `tec:${index}`, carrierId: 'tec', shortName: `${20 + index}`, longName, color: 'FFCD00', textColor: '000000', type: 3, kind: 'bus', area: null }));
  const now = Math.floor(Date.now() / 1000);
  const data = {
    type: 'watch', time: now, feedTime: now, demo: false, silentCarriers: [], missing: 0, lines, stops: [],
    vehicles: { total: 120, estimated: 0, near: null, byCarrier: [{ carrierId: 'tec', vehicles: 120 }] },
    delays: { known: 90, early: 5, onTime: 60, late: 20, veryLate: 5, lines: lines.map(({ id }) => ({ routeId: id, vehicles: 9, late: 8, medianDelay: 660 })) },
    cancelled: { count: 1, items: [{ routeId: 'tec:0', headsign: 'Louvain-la-Neuve Gare Routière par Hamme-Mille', from: 'Jodoigne Gare des bus', scheduled: now + 600 }] },
    detours: { count: 3, items: lines.map(({ id }) => ({ id, since: now, routeIds: [id], missedStops: [], missedCount: 0 })) },
    alerts: { count: 1, items: [{ id: 'a', carrierId: 'tec', header: 'Travaux', routeIds: ['tec:0'] }] },
  };
  const tv = await open(`/display#dsp_${'A'.repeat(43)}`, (page) => page.route(`${API}/v1/display`, (route) => route.fulfill({ json: { name: 'Vigie', theme: 'light', data }, headers: { 'Access-Control-Allow-Origin': '*' } })), TV);
  await tv.page.getByText('Déviations', { exact: true }).waitFor();
  for (const name of names) await tv.page.getByText(name, { exact: true }).first().waitFor();
  const cut = await tv.page.evaluate(() =>
    [...document.querySelectorAll('#root *')].filter((node) => node.children.length === 0 && node.textContent && (node.scrollWidth > node.clientWidth + 1 || node.scrollHeight > node.clientHeight + 6)).map((node) => node.textContent),
  );
  assert.deepEqual(cut, []);
  if (process.env.SHOT) await tv.page.screenshot({ path: process.env.SHOT });
  await tv.close();
});
