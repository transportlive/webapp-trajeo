/** One test for each defect that the test campaign of December 2026 found in a page. */
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { API, CORS, anyVehicle, goTo, nearNamur, newPassword, open, register, until } from './support.mjs';

const PICTURE = fileURLToPath(new URL('../assets/icon.png', import.meta.url));
const json = (path) => fetch(API + path).then((response) => response.json());
const button = (page, name) => page.getByRole('button', { name }).filter({ visible: true }).first();
const enc = encodeURIComponent;

/** What a reader follows, before the app starts. */
const following = (...items) => (page) =>
  page.addInitScript((list) => {
    const notify = { alerts: true, delayMinutes: 10, days: [1, 2, 3, 4, 5], from: null, to: null };
    localStorage.setItem('trajeo.follows', JSON.stringify({ items: list.map((item) => ({ ...item, notify, createdAt: 1, dirty: false })), removed: [], account: null }));
  }, items);

/** A line of the TEC with alerts in force. */
async function disturbed() {
  const { items } = await json('/v1/alerts?limit=200');
  const alert = items.find((item) => item.carrierId === 'tec' && item.routeIds.length);
  const { route, alerts } = await json(`/v1/routes/${enc(alert.routeIds[0])}`);
  return { alert, count: alerts.length, follow: { kind: 'route', id: route.id, name: route.longName } };
}

test('a photo is sent under the policy of the host, and a wrong model is said under its field', async () => {
  const { page, errors, close } = await open('/profile');
  await register(page, 'photo@example.test', newPassword());
  const { routeId } = await anyVehicle();
  await goTo(page, `/photos/new?routeId=${enc(routeId)}`);
  const chooser = page.waitForEvent('filechooser');
  await button(page, 'Choisir une photo').click();
  await (await chooser).setFiles(PICTURE);
  const model = page.getByLabel('Modèle du véhicule (facultatif)', { exact: true });
  await model.fill('Citaro 🚌');
  for (const box of (await page.getByRole('checkbox').all()).slice(0, 2)) await box.click();
  await page.getByText(/^Lettres, chiffres/).waitFor();
  const send = button(page, 'Envoyer la photo');
  assert.equal(await send.isDisabled(), true);
  await model.fill('Citaro (O 530)');
  assert.equal(await page.getByText(/^Lettres, chiffres/).count(), 0);
  await send.click();
  await page.getByText(/^Photo envoyée/).waitFor();
  assert.deepEqual(errors, []);
  await close();
});

test('every alert is counted and opens, past the first thousands', async () => {
  const { alert } = await disturbed();
  const all = Array.from({ length: 3_088 }, (_, index) => ({ ...alert, id: `tec:many-${index}`, header: `Avis ${index}` }));
  const answer = (route) => {
    const params = new URL(route.request().url()).searchParams;
    const [start, limit] = [Number(params.get('cursor') ?? 0), Math.min(500, Number(params.get('limit') ?? 100))];
    const end = start + limit;
    return route.fulfill({ json: { feedTime: 1, items: all.slice(start, end), nextCursor: end < all.length ? String(end) : null }, headers: CORS });
  };
  const { page, close } = await open('/alerts?scope=all', async (target) => {
    await target.route(/\/v1\/alerts\?/, answer);
    await target.route(/\/v1\/alerts\/tec%3Amany-3050/, (route) => route.fulfill({ json: all[3_050], headers: CORS }));
  });
  await page.getByText(/^3.?088 alertes$/).waitFor();
  await goTo(page, '/alerts/tec%3Amany-3050');
  await page.getByRole('heading', { name: 'Avis 3050' }).waitFor();
  await close();
  // A server that does not give one alert alone still gives them all.
  const older = await open('/alerts/tec%3Amany-3050', async (target) => {
    await target.route(/\/v1\/alerts\?/, answer);
    await target.route(/\/v1\/alerts\/tec/, (route) => route.fulfill({ status: 404, json: { error: { code: 'not_found', message: '' } }, headers: CORS }));
  });
  await older.page.getByRole('heading', { name: 'Avis 3050' }).waitFor();
  await older.close();
});

test('a followed line with alerts, cancelled trips or unknown delays is never said to be calm', async () => {
  const { count, follow } = await disturbed();
  const seen = async (prepare) => {
    const { page, text, close } = await open('/following', async (target) => {
      await following(follow)(target);
      await prepare?.(target);
    });
    await page.getByText(follow.name).first().waitFor();
    await until(async () => !/Chargement/.test(await text()), 'the state of the line');
    const shown = await text();
    await close();
    return shown;
  };
  assert.match(await seen(), new RegExp(`${count} alertes? en cours`));
  const reply = (item) => (target) => target.route(/\/v1\/disruptions/, (route) => route.fulfill({ json: { feedTime: 1, items: [{ routeId: follow.id, ...item }] }, headers: CORS }));
  assert.match(await seen(reply({ alerts: 0, cancelled: 3 })), /3 départs supprimés aujourd’hui/);
  const vehicle = await anyVehicle();
  const late = (delay) => async (target) => {
    await reply({ alerts: 0, cancelled: 0 })(target);
    await target.route(/\/v1\/vehicles\?/, (route) => route.fulfill({ json: { feedTime: 1, items: [{ ...vehicle, routeId: follow.id, delay }] }, headers: CORS }));
  };
  const calm = /Rien à signaler/;
  assert.match(await seen(late(0)), calm);
  assert.doesNotMatch(await seen(late(null)), calm);
  const older = await seen(async (target) => {
    await late(0)(target);
    await target.route(/\/v1\/disruptions/, (route) => route.fulfill({ status: 404, json: { error: { code: 'not_found', message: '' } }, headers: CORS }));
  });
  assert.doesNotMatch(older, calm);
});

test('the text typed under all the alerts does not filter mine', async () => {
  const { count, follow } = await disturbed();
  const { page, close } = await open('/alerts', following(follow));
  const total = page.getByText(new RegExp(`^${count} alertes?$`));
  await total.waitFor();
  await page.getByRole('radio', { name: 'Toutes' }).click();
  await page.getByRole('textbox').fill('zzz');
  await page.getByText(/^0 alerte$/).waitFor();
  await page.getByRole('radio', { name: 'Mes lignes' }).click();
  await total.waitFor();
  await close();
});

test('a new zone asked from a block leaves the saved ones as they are', async () => {
  const { page, close } = await open('/profile', nearNamur);
  await register(page, 'zones@example.test', newPassword());
  const saveAs = async (name) => {
    await button(page, 'Enregistrer cette zone').click();
    await page.getByLabel('Nom de la zone', { exact: true }).fill(name);
    await button(page, 'Enregistrer cette zone').click();
    await page.getByText('Zone enregistrée.').waitFor();
  };
  await goTo(page, '/zone');
  await saveAs('Zone Un');
  await goTo(page, '/board/places');
  await button(page, /^Zone Un/).click();
  await button(page, 'Enregistrer les changements').waitFor();
  await goTo(page, '/board/add');
  await button(page, /^Activité d’une zone/).click();
  await button(page, 'Observer une nouvelle zone').click();
  await page.waitForURL(/\/zone$/);
  await saveAs('Zone Deux');
  await goTo(page, '/board/places');
  await button(page, /^Zone Deux/).waitFor();
  await button(page, /^Zone Un/).waitFor();
  await close();
});

test('taking a block back leaves the one added since, and the offer goes away', async () => {
  const { page, close } = await open('/profile');
  await register(page, 'undo@example.test', newPassword());
  const names = async () => (await page.getByRole('button', { name: /^Retirer/ }).all()).length;
  await goTo(page, '/board');
  await button(page, 'Modifier').click();
  await until(async () => (await names()) === 2, 'the blocks of a new account');
  await button(page, /^Retirer/).click();
  await until(async () => (await names()) === 1, 'one block less');
  await button(page, /^Retirer/).click();
  await until(async () => (await names()) === 0, 'no block left');
  await button(page, 'Ajouter un bloc').click();
  await button(page, /^Perturbations/).click();
  await page.waitForURL(/\/board$/);
  await until(async () => (await names()) === 1, 'one block more');
  const undo = button(page, 'Annuler');
  await undo.click();
  await until(async () => (await names()) === 2, 'both of them');
  await button(page, /^Retirer/).click();
  await undo.waitFor();
  await undo.waitFor({ state: 'detached', timeout: 8_000 });
  await close();
});

test('the pages of the dashboard ask for an account before anything is typed', async () => {
  for (const path of ['/board/commute/some-id', '/board/commute/new', '/board/add', '/board/places']) {
    const { page, close } = await open(path);
    await page.getByText(/Le tableau demande un compte/).waitFor();
    await button(page, 'Se connecter').waitFor();
    assert.equal(await page.getByRole('textbox').count(), 0, path);
    await close();
  }
});

test('the same notice names its stop, or is written once', async () => {
  const { announced } = await json('/v1/detours?source=announced');
  const [item] = announced;
  const at = (alertId, name) => ({ ...item, notice: { ...item.notice, alertId, header: 'Avis', description: 'Cet arrêt n’est pas desservi.' }, stops: name ? [{ id: name, name, lat: 50, lon: 4, routeIds: item.routeIds }] : [] });
  const { page, close } = await open('/detours', (target) =>
    target.route(/\/v1\/detours\?/, (route) => route.fulfill({ json: { detours: [], announced: [at('a', 'Moulin'), at('b', 'Église'), at('c'), at('d')] }, headers: CORS })),
  );
  const notices = page.getByRole('button', { name: /Cet arrêt n’est pas desservi/ });
  await notices.first().waitFor();
  assert.equal(await notices.count(), 3);
  await page.getByText('Arrêt : Moulin').waitFor();
  await page.getByText('Arrêt : Église').waitFor();
  await close();
});

test('the film tells a wrong time from one that is not recorded', async () => {
  const { page, close } = await open('/zone', nearNamur);
  await page.getByText('Revoir le film').click();
  const field = page.getByLabel('Début (HH:MM)', { exact: true });
  const say = async (time) => {
    await field.fill(time);
    await button(page, 'Aller à cette heure').click();
    return page.getByText(/^(Écrivez une heure comme|Choisissez un début)/).last().innerText();
  };
  assert.match(await say('9h5'), /^Écrivez une heure/);
  // The last half hour that can be shown started at least 30 minutes ago.
  const soon = new Intl.DateTimeFormat('fr-BE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Brussels' }).format(Date.now() - 60_000);
  assert.match(await say(soon.replace(' h ', ':')), /^Choisissez un début entre le .+ à \d\d:\d\d et le .+ à \d\d:\d\d/);
  await close();
});

test('the tab of the browser has the name of the page', async () => {
  const vehicle = await anyVehicle();
  const { route } = await json(`/v1/routes/${enc(vehicle.routeId)}`);
  const { items: stops } = await json('/v1/stops?bbox=4.85,50.45,4.89,50.48');
  const { items: alerts } = await json('/v1/alerts?limit=1');
  const { page, close } = await open('/', nearNamur);
  await page.getByRole('tab', { name: 'Trajet' }).waitFor();
  assert.match(await page.title(), /\| Trajeo$/);
  const expected = [
    [`/stop/${enc(stops[0].id)}`, stops[0].name],
    [`/line/${enc(route.id)}`, `Ligne ${route.shortName}`],
    [`/vehicle/${vehicle.handle}`, `Ligne ${route.shortName}`],
    [`/alerts/${enc(alerts[0].id)}`, alerts[0].header],
    ['/alerts', 'Alertes'],
    ['/trip', 'Trajet'],
    ['/following', 'Suivis'],
    ['/search', 'Recherche'],
    ['/profile', 'Profil'],
    ['/zone', 'zone'],
    ['/legal/privacy', 'confidentialité'],
  ];
  for (const [path, name] of expected) {
    await goTo(page, path);
    await until(async () => (await page.title()).toLowerCase().includes(name.toLowerCase()), `${path}: ${name}`, 5_000).catch(async () => assert.fail(`${path}: expected ${name}, got ${await page.title()}`));
    assert.match(await page.title(), / · Trajeo$/, path);
  }
  await goTo(page, '/');
  await until(async () => /\| Trajeo$/.test(await page.title()), 'the name of the app again');
  await close();
});

test('a line chosen in the search is a block at once, and never the same one twice', async () => {
  const { page, text, close } = await open('/profile');
  await register(page, 'twice@example.test', newPassword());
  const choose = async () => {
    await goTo(page, '/board');
    await button(page, 'Ajouter un bloc').click();
    await button(page, /^Ponctualité d’une ligne/).click();
    await button(page, 'Choisir une ligne').click();
    await page.getByRole('textbox').fill('4');
    await button(page, /^Ligne 4/).click();
  };
  await choose();
  await page.waitForURL(/\/board$/);
  await page.getByText('Ponctualité d’une ligne').first().waitFor();
  await choose();
  await page.waitForURL(/\/board\/add$/);
  await page.getByText('Ce bloc est déjà dans votre tableau.').waitFor();
  assert.doesNotMatch(await text(), /limite est atteinte/);
  await close();
});

test('Escape closes the panels that float on the map', async () => {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    const { page, close } = await open('/', nearNamur, { viewport });
    for (const [name, content] of [['Calques', 'Calques'], [/^Filtrer/, 'Filtrer la carte']]) {
      await button(page, name).click();
      const shown = page.getByRole('heading', { name: content, exact: true }).filter({ visible: true }).first();
      await shown.waitFor();
      await page.keyboard.press('Escape');
      await shown.waitFor({ state: 'detached' });
    }
    await close();
  }
});

test('a text that is too long is cut, and an unknown case number is said to be unknown', async () => {
  const { page, close } = await open('/search');
  const field = page.getByRole('textbox');
  await field.fill('x'.repeat(500));
  assert.ok((await field.inputValue()).length <= 200);
  await goTo(page, '/notice');
  await page.getByLabel('Numéro de dossier', { exact: true }).fill('0000-unknown');
  await button(page, 'Voir la décision').click();
  await page.getByText(/^Aucun dossier ne porte ce numéro/).waitFor();
  await close();
});
