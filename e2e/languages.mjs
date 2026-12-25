/** The app in Dutch and in English, and the change from one to the other. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { API, newPassword, open, until } from './support.mjs';

const SHOTS = process.env.SHOTS;
const TV = { viewport: { width: 1920, height: 1080 } };
const shot = (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png` });
const lang = (page) => page.evaluate(() => document.documentElement.lang);
/** Words that only French uses, in what a page shows and says. */
const FRENCH = /\b(arrêts?|lignes?|véhicules?|horaires?|retards?|voir|votre|vos|compte|réglages|prochains?|départs?|avec|dans|sur|les|des|une)\b/i;

/** Every text and every label of the page, without the names and the words of the operators. */
const wordsOf = (page) =>
  page.evaluate(() => {
    const labels = [...document.querySelectorAll('[aria-label],[placeholder]')].filter((node) => node.checkVisibility()).map((node) => node.getAttribute('aria-label') ?? node.getAttribute('placeholder'));
    return [document.title, ...document.querySelector('#root').innerText.split('\n'), ...labels];
  });

const CASES = {
  nl: { locale: 'nl-BE', tabs: ['Kaart', 'Reis', 'Gevolgd'], settings: 'Instellingen' },
  en: { locale: 'en-GB', tabs: ['Map', 'Journey', 'Following'], settings: 'Settings' },
};
/** The words of the operators stay in the language in which they were written. */
async function operatorTexts(code) {
  const { items } = await (await fetch(`${API}/v1/alerts?state=all&limit=500&lang=${code}`)).json();
  return [...new Set(items.flatMap(({ header, description }) => [header, ...description.split('\n')]))];
}
const PAGES = ['/', '/trip', '/following', '/list', '/alerts', '/detours', '/network', '/network/data', '/network/statistics', '/learn', '/learn/reseaux', '/tickets', '/profile', '/progress', '/account/sign-in', '/account/register', '/places', '/search', '/developers', '/legal', '/legal/privacy', '/legal/terms', '/legal/mentions', '/photos/mine', '/board', '/past', '/zone'];

for (const [code, { locale, tabs }] of Object.entries(CASES)) {
  test(`a browser in ${code} gets the whole app in ${code}`, async () => {
    const { page, errors, close } = await open('/', undefined, { locale });
    for (const tab of tabs) await page.getByRole('tab', { name: tab }).or(page.getByRole('link', { name: tab })).or(page.getByRole('button', { name: tab, exact: true })).first().waitFor();
    assert.match(await lang(page), new RegExp(`^${code}`));
    const left = [];
    for (const path of PAGES) {
      await page.goto(new URL(path, page.url()).href);
      await page.waitForTimeout(700);
      for (const text of await wordsOf(page)) if (FRENCH.test(text)) left.push(`${path}: ${text.slice(0, 140)}`);
      await shot(page, `${code}-390-${path.replaceAll('/', '_')}`);
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(wide <= 0, `${path} is ${wide}px too wide`);
    }
    const theirs = await operatorTexts(code);
    assert.deepEqual([...new Set(left)].filter((text) => !theirs.some((words) => text.includes(words.slice(0, 60)))), []);
    assert.deepEqual(errors, []);
    await close();
  });
}
test('a French browser downloads no other language', async () => {
  const { page, requests, close } = await open('/');
  await page.getByText('Suivis').first().waitFor();
  assert.match(await lang(page), /^fr/);
  const before = requests.filter((url) => url.endsWith('.js')).length;
  await page.goto(new URL('/profile', page.url()).href);
  await page.getByRole('radio', { name: 'Nederlands' }).click();
  await page.getByRole('radio', { name: 'Nederlands', checked: true }).waitFor();
  assert.ok(requests.filter((url) => url.endsWith('.js')).length > before);
  await close();
});

test('the language changes at once, on the same page, and stays', async () => {
  const { page, errors, close } = await open('/account/register');
  await page.getByLabel('E-mail', { exact: true }).fill('ada@example.test');
  await page.getByLabel('Pseudonyme', { exact: true }).fill('Ada');
  const loads = await page.evaluate(() => performance.timeOrigin);
  await page.getByRole('radio', { name: 'Nederlands' }).click();
  await page.getByLabel('Schuilnaam', { exact: true }).waitFor();
  assert.equal(new URL(page.url()).pathname, '/account/register');
  assert.equal(await page.getByLabel('Schuilnaam', { exact: true }).inputValue(), 'Ada', 'what was typed is still there');
  assert.equal(await page.evaluate(() => performance.timeOrigin), loads, 'not loaded again');
  assert.equal(await lang(page), 'nl-BE');
  await until(() => page.evaluate(() => document.activeElement?.getAttribute('aria-checked') === 'true'), 'the keyboard stays on the choice');
  await page.reload();
  await page.getByLabel('Schuilnaam', { exact: true }).waitFor();
  await page.getByRole('radio', { name: 'English' }).click();
  await page.getByLabel('Nickname', { exact: true }).waitFor();
  await page.goto(new URL('/', page.url()).href);
  await page.getByText('Journey').first().waitFor();
  assert.match(await page.title(), /^Buses, trams, metros and trains/);
  assert.deepEqual(errors, []);
  await close();
});

test('a change in the middle keeps the pages that are under the settings', async () => {
  const { page, close } = await open('/learn/reseaux', undefined, { locale: 'fr-BE' });
  await page.getByRole('heading').first().waitFor();
  await page.goto(new URL('/', page.url()).href);
  await page.getByText('Suivis').first().click();
  await page.waitForURL(/following/);
  const settings = page.getByRole('button', { name: /profil|réglages/i }).or(page.getByRole('link', { name: /profil|réglages/i })).first();
  await settings.click();
  await page.waitForURL(/profile/);
  await page.getByRole('radio', { name: 'Nederlands' }).click();
  await page.getByRole('radio', { name: 'Nederlands', checked: true }).waitFor();
  assert.equal(new URL(page.url()).pathname, '/profile');
  await page.goBack();
  await page.waitForURL(/following/);
  await page.getByText('Gevolgd').first().waitFor();
  assert.ok(!(await page.locator('#root').innerText()).includes('Suivis'));
  await close();
});

test('a link of the site opens the app in its language, unless another one was chosen', async () => {
  const { page, close } = await open('/profile?lang=nl');
  await page.getByRole('radio', { name: 'Nederlands', checked: true }).waitFor();
  await page.goto(new URL('/profile', page.url()).href);
  await page.getByRole('radio', { name: 'Nederlands', checked: true }).waitFor();
  await page.getByRole('radio', { name: 'Français' }).click();
  await page.getByRole('radio', { name: 'Français', checked: true }).waitFor();
  await page.goto(new URL('/profile?lang=en', page.url()).href);
  await page.getByRole('radio', { name: 'Français', checked: true }).waitFor();
  await close();
});

test('names and alerts follow the language, an alert in another one says so', async () => {
  const { page, close } = await open('/search', undefined, { locale: 'nl-BE' });
  await page.getByRole('searchbox').or(page.getByRole('textbox')).last().fill('namur gare');
  const stop = page.getByRole('button', { name: /^Namen Station/ }).first();
  await stop.click();
  await page.getByRole('heading', { name: /^Namen Station/ }).first().waitFor();
  const { items } = await (await fetch(`${API}/v1/alerts?state=all&limit=200&lang=nl`)).json();
  const [own, other] = ['nl', 'fr'].map((code) => items.find((item) => item.language === code));
  await page.goto(new URL(`/alerts/${encodeURIComponent(own.id)}`, page.url()).href);
  await page.locator('[lang="nl"]', { hasText: own.header }).first().waitFor();
  assert.equal(await page.getByText(/enkel in het|alleen in het/).count(), 0);
  await page.goto(new URL(`/alerts/${encodeURIComponent(other.id)}`, page.url()).href);
  await page.locator('[lang="fr"]', { hasText: other.header }).first().waitFor();
  await page.getByText(/(enkel|alleen) in het Frans/).waitFor();
  await close();
});

test('texts that cannot be downloaded leave the app in French, and say it', async () => {
  const { page, close } = await open('/profile');
  await page.getByRole('radio', { name: 'Nederlands' }).waitFor();
  await page.waitForTimeout(500);
  await page.route(/\.js$/, (route) => route.abort());
  await page.getByRole('radio', { name: 'Nederlands' }).click();
  await page.getByText(/Cette langue n’a pas pu être chargée/).waitFor();
  await page.getByRole('radio', { name: 'Français', checked: true }).waitFor();
  await close();
});

for (const language of ['nl', 'en', 'turns']) {
  test(`a television has its own language: ${language}`, async () => {
    const names = (await (await fetch(`${API}/v1/names?lang=nl`)).json()).names;
    assert.ok(Object.keys(names).length > 10);
    const time = Math.floor(Date.now() / 1000);
    const data = {
      type: 'watch', time, feedTime: time, demo: false, silentCarriers: [], missing: 0, lines: [], stops: [], departures: [],
      cancelled: { count: 2, items: [{ routeId: 'x', headsign: Object.keys(names)[0], from: 'A', scheduled: time }] },
      vehicles: { total: 12, estimated: 3, near: null, byCarrier: [{ carrierId: 'tec', vehicles: 12 }] },
      delays: { known: 9, early: 1, onTime: 5, late: 2, veryLate: 1, lines: [] },
      detours: { count: 0, items: [] },
      alerts: { count: 1, items: [{ id: 'a', carrierId: 'tec', header: 'Travaux', headers: { fr: 'Travaux', nl: 'Werken', en: 'Works' }, routeIds: [] }] },
    };
    const { page, errors, close } = await open(`/display#dsp_${'A'.repeat(43)}`, async (target) => {
      if (language === 'turns') await target.clock.install();
      await target.route(`${API}/v1/display`, (route) => route.fulfill({ json: { name: 'Vigie', theme: 'light', language, data: { ...data, time: Math.floor(Date.now() / 1000) } }, headers: { 'Access-Control-Allow-Origin': '*' } }));
    }, TV);
    if (language !== 'turns') {
      await until(async () => (await lang(page)).startsWith(language), 'the language of the board');
      await page.getByText({ nl: 'Werken', en: 'Works' }[language]).waitFor();
      await shot(page, `tv-${language}`);
      const left = (await wordsOf(page)).filter((text) => FRENCH.test(text));
      assert.deepEqual(left, []);
    } else {
      for (const [word, code] of [['Travaux', 'fr'], ['Werken', 'nl'], ['Works', 'en'], ['Travaux', 'fr']]) {
        await page.getByText(word, { exact: true }).waitFor();
        await until(async () => (await lang(page)).startsWith(code), code);
        await page.clock.runFor(20_100);
      }
    }
    assert.equal(await page.evaluate(() => localStorage.getItem('trajeo.language')), null, 'the choice of the device stays');
    assert.deepEqual(errors, []);
    await close();
  });
}

test('an account follows the language of its app', async () => {
  const sent = [];
  const { page, close } = await open('/profile', undefined, { locale: 'nl-BE' });
  await page.getByRole('button', { name: 'Een account maken' }).click();
  page.on('request', (request) => request.method() === 'PATCH' && request.url().endsWith('/v1/me') && sent.push(request.postDataJSON()));
  const field = (name) => page.getByLabel(name, { exact: true });
  await field('E-mail').fill('piet@example.test');
  await field('Wachtwoord').fill(newPassword());
  await field('Schuilnaam').fill('Piet');
  await field('Geboortedatum (DD/MM/JJJJ)').fill('24/05/1998');
  await page.getByRole('checkbox').click();
  await page.getByRole('button', { name: 'Mijn account maken' }).last().click();
  await page.getByText('piet@example.test').first().waitFor();
  await until(() => sent.length > 0, 'the language of the account');
  assert.deepEqual(sent[0], { language: 'nl' });
  await close();
});
