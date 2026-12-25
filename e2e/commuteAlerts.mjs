import assert from 'node:assert/strict';
import { test } from 'node:test';
import { API, CORS, base, goTo, newPassword, open, register, until } from './support.mjs';

const WITH_WORKER = { serviceWorkers: 'allow' };
const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/e2e';

/** A browser without a screen has no push service: its answer is played here. */
const stubPushService = (target) =>
  target.addInitScript((endpoint) => {
    let held = null;
    globalThis.unsubscribed = 0;
    const make = (options) => ({
      endpoint,
      options,
      toJSON: () => ({ endpoint, expirationTime: null, keys: { p256dh: 'p'.repeat(87), auth: 'a'.repeat(22) } }),
      unsubscribe: async () => {
        held = null;
        globalThis.unsubscribed++;
        return true;
      },
    });
    PushManager.prototype.getSubscription = async () => held;
    PushManager.prototype.subscribe = async (options) => (held = make({ applicationServerKey: options.applicationServerKey.buffer }));
  }, ENDPOINT);

async function pickStop(page, row, name) {
  await page.getByRole('button', { name: row }).click();
  await page.getByRole('searchbox').or(page.getByRole('textbox')).last().fill(name);
  await page.getByRole('button', { name: new RegExp(name, 'i') }).first().click();
  await page.getByRole('button', { name: new RegExp(`${row}.*${name}`, 'is') }).waitFor();
}

/** From the profile page: signed in, on the form of a new journey with its two stops. */
async function fillCommute(page, email, [from, to]) {
  await register(page, email, newPassword());
  await goTo(page, '/board/commute/new');
  await page.getByLabel('Nom', { exact: true }).fill('Travail');
  await pickStop(page, 'Arrêt de départ', from);
  await pickStop(page, 'Arrêt d’arrivée', to);
}

const TEC = ['Charleroi Gare Centrale', 'Anderlues Monument'];
const theSwitch = (page) => page.getByRole('switch', { name: /^Me prévenir/ });

test('a journey is watched: the alert, its next departure, the notification, then the end', async () => {
  const { page, errors, close } = await open('/profile', stubPushService, { ...WITH_WORKER, permissions: ['notifications'] });
  await fillCommute(page, 'alerts@example.test', TEC);
  assert.equal(await theSwitch(page).isChecked(), false, 'off until the person turns it on');
  await theSwitch(page).click();
  await page.getByText('Nous répétons ce que le transporteur annonce', { exact: false }).waitFor();

  // Notifications of this browser: the server gets the address and the two public values.
  const sent = page.waitForRequest((request) => request.method() === 'POST' && request.url().endsWith('/v1/me/devices'));
  await page.getByRole('button', { name: 'Activer les notifications' }).click();
  const body = (await sent).postDataJSON();
  assert.deepEqual([body.platform, body.subscription.endpoint, Object.keys(body.subscription.keys).sort()], ['web', ENDPOINT, ['auth', 'p256dh']]);
  await page.getByText('Les arrêter sur cet appareil').waitFor();

  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await until(() => !page.url().endsWith('/new'), 'saved');
  await goTo(page, '/following');
  await page.getByRole('switch', { name: /^Travail/, checked: true }).waitFor();
  const alert = page.getByRole('button', { name: /ne roule pas/ });
  await alert.click();
  await page.getByRole('heading', { name: /^Votre .* de \d\d:\d\d ne roule pas$/ }).waitFor();
  await page.getByText(/^Direction /).first().waitFor();
  const alertPath = new URL(page.url()).pathname;
  assert.match(alertPath, /^\/board\/alerts\/[\w-]+$/);

  // A message that arrives while the app is open leads to the same page, without a new one.
  await goTo(page, '/following');
  const session = await page.context().newCDPSession(page);
  const registered = new Promise((resolve) => session.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => registrations[0] && resolve(registrations[0].registrationId)));
  await session.send('ServiceWorker.enable');
  const data = { type: 'commute', alertId: alertPath.split('/').pop() };
  await session.send('ServiceWorker.deliverPushMessage', { origin: base, registrationId: await registered, data: JSON.stringify({ title: 'Votre bus', body: 'Départ suivant', data }) });
  const shown = () => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map(({ title, tag }) => [title, tag]));
  await until(async () => (await shown()).length === 1, 'the notification');
  assert.deepEqual(await shown(), [['Votre bus', `commute-${data.alertId}`]]);
  await page.evaluate((sentData) => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'notification', data: sentData } })), data);
  await until(() => page.url().endsWith(alertPath), 'the page of the alert');
  // No page and no answer of the server is kept by the worker.
  assert.deepEqual(await page.evaluate(() => caches.keys()), []);

  await page.getByRole('button', { name: 'Supprimer cette alerte' }).click();
  await until(() => !page.url().endsWith(alertPath), 'left the alert');
  await goTo(page, '/following');
  await page.getByRole('switch', { name: /^Travail/ }).click();
  await page.getByRole('switch', { name: /^Travail/, checked: false }).waitFor();
  assert.equal(await page.getByRole('button', { name: /ne roule pas/ }).count(), 0);

  await goTo(page, '/account');
  await page.getByRole('button', { name: 'Se déconnecter' }).click();
  await until(() => page.evaluate(() => globalThis.unsubscribed === 1), 'the browser receives nothing more');
  const kept = await page.evaluate(() => JSON.stringify({ ...localStorage }));
  assert.ok(!kept.includes('googleapis'), 'the address of the browser is not kept');
  assert.deepEqual(errors, []);
  await close();
});

test('each state of the notifications is explained', async () => {
  const config = await fetch(`${API}/v1/config`).then((response) => response.json());
  const states = [
    [(target) => target.addInitScript(() => delete globalThis.PushManager), {}, /Ce navigateur ne reçoit pas de notifications/],
    [(target) => target.addInitScript(() => Object.defineProperty(Notification, 'permission', { value: 'denied' })), {}, /Vous avez bloqué les notifications/],
    [(target) => target.addInitScript(() => delete globalThis.PushManager), { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' }, /Sur l’écran d’accueil/],
    [(target) => target.route(/\/v1\/config$/, (route) => route.fulfill({ json: { ...config, webPushKey: null }, headers: CORS })), {}, /ne sont pas en service/],
  ];
  for (const [index, [prepare, options, text]] of states.entries()) {
    const { page, close } = await open('/profile', prepare, options);
    await register(page, `state${index}@example.test`, newPassword());
    await goTo(page, '/board/alerts');
    await page.getByText(text).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Activer les notifications' }).count(), 0);
    await close();
  }
});

test('a carrier that does not publish its cancelled departures is named before anything is saved', async () => {
  const { page, close } = await open('/profile');
  await fillCommute(page, 'mute@example.test', ['Schuman', 'Stockel']);
  await page.getByText(/STIB.* ne publie pas ses départs supprimés/).waitFor();
  await close();
});

test('signed out, the alerts ask for an account', async () => {
  const { page, close } = await open('/board/alerts');
  await page.getByRole('button', { name: 'Créer un compte' }).or(page.getByText(/demande un compte/)).first().waitFor();
  await close();
});
