import assert from 'node:assert/strict';
import { test } from 'node:test';
import { API, goTo, newPassword, open, register, until } from './support.mjs';

const SIZES = { full: { viewport: { width: 1920, height: 1080 } }, small: { viewport: { width: 1280, height: 720 } }, tall: { viewport: { width: 1080, height: 1920 } } };
const shot = (page, name) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });

/** A merchant with one board, on the page of this board. */
async function makeShop(page, email, board) {
  await register(page, email, newPassword());
  await goTo(page, '/account/kind');
  await page.getByRole('button', { name: 'Passer en compte commerçant' }).click();
  await page.getByRole('button', { name: /^Mes écrans/ }).click();
  await page.getByRole('button', { name: 'Nouvel écran de départs' }).click();
  await page.getByLabel('Nom de l’écran', { exact: true }).fill(board);
  await page.getByRole('button', { name: 'Ajouter un arrêt' }).click();
  await page.getByRole('searchbox').or(page.getByRole('textbox')).last().fill('namur gare');
  await page.getByRole('button', { name: /namur gare/i }).first().click();
  await page.getByRole('button', { name: 'Créer l’écran' }).click();
  await page.getByRole('button', { name: 'Connecter une télévision' }).waitFor();
}

async function codeOn(tv) {
  const tiles = tv.getByRole('img', { name: /^Code\s: / });
  await tiles.waitFor();
  return (await tiles.getAttribute('aria-label')).replace(/^Code\s:/, '').replaceAll(' ', '');
}

async function connect(page, code, name, step = async () => {}) {
  await page.getByRole('button', { name: 'Connecter une télévision' }).last().click();
  await page.getByLabel('Code affiché sur la télévision', { exact: true }).fill(` ${code.slice(0, 4).toLowerCase()}-${code.slice(4)}`);
  await page.getByLabel('Nom de la télévision', { exact: true }).fill(name);
  await step('type');
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByText('Est-ce bien votre télévision ?').waitFor();
  await step('confirm');
  await page.getByRole('button', { name: 'Connecter cette télévision' }).click();
  await page.getByText(new RegExp(`${name}.*est connectée`)).waitFor();
}

const cutTexts = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('#root *')]
      .filter((node) => node.children.length === 0 && node.textContent && (node.scrollWidth > node.clientWidth + 1 || node.scrollHeight > node.clientHeight + 6))
      .map((node) => node.textContent),
  );

test('a television shows a code, its owner types it, and only this television gets the board', async () => {
  const tv = await open('/tv', undefined, SIZES.full);
  const other = await open('/tv', undefined, SIZES.small);
  const [code, otherCode] = [await codeOn(tv.page), await codeOn(other.page)];
  assert.match(code, /^[2-9CFHJKMNPRTVWXY]{8}$/);
  assert.notEqual(code, otherCode);
  for (const [name, { page }] of [['full', tv], ['small', other]]) {
    await page.getByRole('img', { name: /^Code QR/ }).waitFor();
    await page.waitForTimeout(500);
    assert.deepEqual(await cutTexts(page), [], name);
    await shot(page, `waiting-${name}`);
  }
  // No account, no menu, nothing to press.
  assert.equal(await tv.page.getByRole('button').count(), 0);

  const { page, errors, requests, close } = await open('/profile');
  await makeShop(page, 'tv1@example.test', 'Boulangerie');
  await connect(page, code, 'Vitrine', (step) => shot(page, `owner-${step}`));
  await tv.page.getByText('Boulangerie').waitFor();
  assert.equal(await codeOn(other.page), otherCode, 'the other one still waits');
  await shot(tv.page, 'board');
  const kept = await tv.page.evaluate(() => JSON.parse(localStorage.getItem('trajeo.television')));
  assert.match(kept.display, /^tvd_[\w-]{43}$/);
  assert.deepEqual([kept.waiting, kept.code], [null, null]);
  // Neither the code nor a secret is in an address.
  for (const secret of [code, kept.display]) assert.ok(![...requests, ...tv.requests].some((url) => url.includes(secret)));
  const asked = new Set(tv.requests.filter((url) => url.startsWith(API)).map((url) => new URL(url).pathname));
  assert.deepEqual([...asked].sort(), ['/v1/carriers', '/v1/config', '/v1/display', '/v1/names', '/v1/televisions']);

  // Switched off and on again.
  await tv.page.reload();
  await tv.page.getByText('Boulangerie').waitFor();

  await page.getByRole('button', { name: 'Voir l’écran' }).click();
  await page.getByText('affiche l’écran en ce moment').waitFor({ timeout: 20_000 });
  await shot(page, 'owner-list');
  await connect(page, otherCode, 'Comptoir');
  await other.page.getByText('Boulangerie').waitFor();
  await page.getByRole('button', { name: 'Voir l’écran' }).click();
  await page.getByRole('button', { name: 'Déconnecter Vitrine' }).click();
  await page.getByRole('button', { name: 'Déconnecter Vitrine' }).click();
  await page.getByText('Télévision déconnectée.').waitFor();
  await tv.page.getByText(/n’affiche plus d’écran/).waitFor({ timeout: 40_000 });
  assert.notEqual(await codeOn(tv.page), code);
  await other.page.reload();
  await other.page.getByText('Boulangerie').waitFor();
  assert.deepEqual([...errors, ...tv.errors, ...other.errors], []);
  await Promise.all([tv.close(), other.close(), close()]);
});

test('a remote control reaches the two buttons of a television, and disconnects it', async () => {
  const tv = await open('/tv', undefined, SIZES.small);
  const { page, close } = await open('/profile');
  await makeShop(page, 'tv2@example.test', 'Librairie');
  await connect(page, await codeOn(tv.page), 'Caisse');
  await tv.page.getByText('Librairie').waitFor();
  const focused = () => tv.page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
  assert.equal(await tv.page.getByRole('button').count(), 0);
  await tv.page.keyboard.press('ArrowDown');
  await until(async () => (await focused()) === 'Plein écran', 'the first button has the focus');
  await tv.page.keyboard.press('ArrowRight');
  assert.equal(await focused(), 'Déconnecter cette télévision');
  await shot(tv.page, 'remote');
  await tv.page.keyboard.press('Escape');
  assert.equal(await tv.page.getByRole('button').count(), 0);
  await tv.page.keyboard.press('Enter');
  await until(async () => (await focused()) === 'Plein écran', 'back');
  await tv.page.keyboard.press('ArrowRight');
  await tv.page.keyboard.press('Enter');
  // The harmless answer comes first.
  await until(async () => (await focused()) === 'Annuler', 'the question');
  await tv.page.keyboard.press('ArrowRight');
  await tv.page.keyboard.press('Enter');
  await codeOn(tv.page);
  await page.getByRole('button', { name: 'Voir l’écran' }).click();
  await page.getByText('Aucune télévision connectée.').waitFor();
  await tv.close();
  await close();
});

test('a television that waits goes through a cut of the network, a restart, and a code that ran out', async () => {
  const tv = await open('/tv', (page) => page.clock.install(), SIZES.tall);
  const first = await codeOn(tv.page);
  await shot(tv.page, 'waiting-tall');
  await tv.page.reload();
  assert.equal(await codeOn(tv.page), first, 'the same code after a restart');
  await tv.page.route(`${API}/**`, (route) => route.abort());
  await tv.page.clock.runFor(30_000);
  await tv.page.getByText(/Pas de réponse du serveur/).waitFor();
  assert.equal(await codeOn(tv.page), first, 'the code is still good');
  await until(async () => {
    await tv.page.clock.runFor(60_000);
    return (await tv.page.getByRole('img', { name: /^Code\s: / }).count()) === 0;
  }, 'the code is not shown any more once it ran out');
  await tv.page.unroute(`${API}/**`);
  // The server does not know this secret any more.
  await tv.page.route(`${API}/v1/televisions`, (route) => (route.request().method() === 'GET' ? route.fulfill({ status: 401, json: { error: { code: 'code_ended', message: '' } }, headers: { 'Access-Control-Allow-Origin': '*' } }) : route.fallback()), { times: 1 });
  await until(async () => {
    await tv.page.clock.runFor(10_000);
    return (await tv.page.getByRole('img', { name: /^Code\s: / }).count()) === 1;
  }, 'another code by itself');
  assert.notEqual(await codeOn(tv.page), first);
  await tv.close();
});

test('a wrong code connects nothing, and a phone that opens the page of the televisions finds its way', async () => {
  const phone = { viewport: { width: 390, height: 844 } };
  const { page, close } = await open('/profile', undefined, phone);
  await makeShop(page, 'tv3@example.test', 'Pharmacie');
  await page.getByRole('button', { name: 'Connecter une télévision' }).click();
  const field = page.getByLabel('Code affiché sur la télévision', { exact: true });
  await field.fill('2222');
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByText(/Un code compte huit lettres/).waitFor();
  await field.fill('22222222');
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByText(/Aucune télévision n’affiche ce code/).waitFor();
  await shot(page, 'phone-wrong');
  await goTo(page, '/tv');
  await shot(page, 'phone-tv');
  await page.getByRole('button', { name: /Vous êtes sur votre téléphone/ }).click();
  await field.last().waitFor();
  await close();
});
