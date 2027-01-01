/** « Partager cet arrêt », and its link opened by someone who has never seen the app. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { API, open } from './support.mjs';

const SIZES = [
  { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
  { viewport: { width: 1440, height: 900 } },
];
const shot = (page, name) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
const button = (page) => page.getByRole('button', { name: 'Partager cet arrêt' });

/** What the page gave to the system, in the place of the sheet and of the clipboard. */
const system = ({ sheet = 'none', clipboard = 'ok' } = {}) => (page) =>
  page.addInitScript(
    ([sheetMode, clipboardMode]) => {
      globalThis.given = [];
      const answer = (kind, mode) => async (value) => {
        globalThis.given.push([kind, value]);
        if (mode !== 'ok') throw new DOMException('', mode);
      };
      Object.defineProperty(navigator, 'share', { configurable: true, value: sheetMode === 'none' ? undefined : answer('sheet', sheetMode) });
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: answer('clipboard', clipboardMode) } });
    },
    [sheet, clipboard],
  );
const given = (page) => page.evaluate(() => globalThis.given);

async function aStop() {
  const { stops } = await fetch(`${API}/v1/search?q=namur%20gare`).then((response) => response.json());
  for (const stop of stops) {
    const { items } = await fetch(`${API}/v1/stops/${encodeURIComponent(stop.id)}/departures?limit=3`).then((response) => response.json());
    if (items.length) return stop;
  }
  assert.fail('no stop with departures in the mock');
}

for (const size of SIZES) {
  const width = size.viewport.width;

  test(`a stop is copied, and its link shows the departures to anyone, ${width} wide`, async () => {
    const stop = await aStop();
    const from = await open(`/stop/${encodeURIComponent(stop.id)}?from=mail`, system(), size);
    await button(from.page).click();
    await from.page.getByText('Lien copié. Collez-le dans un message.').waitFor();
    const [[kind, link], ...more] = await given(from.page);
    assert.deepEqual([kind, more.length], ['clipboard', 0]);
    // The stop, and nothing else.
    assert.equal(link, `${new URL(from.page.url()).origin}/stop/${stop.id}`);
    const { width: w, height: h } = await button(from.page).boundingBox();
    assert.ok(w >= 44 && h >= 44, `${w} x ${h}`);
    await shot(from.page, `share-copied-${width}`);
    await from.page.getByText('Lien copié. Collez-le dans un message.').waitFor({ state: 'detached' });
    assert.deepEqual(from.errors, []);
    await from.close();

    for (const colorScheme of ['light', 'dark']) {
      const to = await open(new URL(link).pathname, undefined, { ...size, colorScheme });
      await to.page.getByText(stop.name).first().waitFor();
      const departures = to.page.getByText('Prochains passages').first();
      await departures.waitFor();
      const first = to.page.getByRole('button', { name: /^(Ligne|Bus|Tram|Train|Métro) / }).filter({ visible: true });
      await first.first().waitFor();
      await to.page.waitForTimeout(800);
      const box = await departures.boundingBox();
      assert.ok(box.y + 60 < size.viewport.height, `the departures start at ${box.y}`);
      // Whatever covers the title would get this touch.
      const seen = await departures.evaluate((node, [x, y]) => node.contains(document.elementFromPoint(x, y)), [box.x + 10, box.y + box.height / 2]);
      assert.ok(seen, 'nothing stands in front');
      assert.doesNotMatch(await to.text(), /Bienvenue|Créer un compte/);
      await shot(to.page, `share-opened-${width}-${colorScheme}`);
      assert.deepEqual(to.errors, []);
      await to.close();
    }
  });

  test(`a refused copy shows the link, ${width} wide`, async () => {
    const stop = await aStop();
    const { page, close } = await open(`/stop/${encodeURIComponent(stop.id)}`, system({ clipboard: 'NotAllowedError' }), size);
    await button(page).click();
    await page.getByText('La copie n’a pas marché.').waitFor();
    const link = page.getByText(`/stop/${stop.id}`);
    assert.notEqual(await link.evaluate((node) => getComputedStyle(node).userSelect), 'none');
    await shot(page, `share-refused-${width}`);
    await close();
  });

  test(`a stop that is gone is said, ${width} wide`, async () => {
    const { page, close } = await open('/stop/tec:none', undefined, size);
    await page.getByText('Cet arrêt n’existe pas ou n’existe plus.').waitFor();
    await shot(page, `share-gone-${width}`);
    await page.getByRole('button', { name: 'Chercher un arrêt' }).last().click();
    await page.waitForURL(/\/search/);
    await close();
  });
}

test('a phone shows its own sheet, and closing it is not an error', async () => {
  const stop = await aStop();
  for (const sheet of ['ok', 'AbortError']) {
    const { page, errors, close } = await open(`/stop/${encodeURIComponent(stop.id)}`, system({ sheet }), SIZES[0]);
    await button(page).click();
    await page.waitForFunction(() => globalThis.given.length > 0);
    await page.waitForTimeout(300);
    const [[kind, value], ...more] = await given(page);
    assert.deepEqual([kind, Object.keys(value).sort(), more.length], ['sheet', ['title', 'url'], 0]);
    assert.doesNotMatch(await page.locator('#root').innerText(), /Lien copié|La copie/);
    assert.deepEqual(errors, []);
    await close();
  }
});

test('ids and names with odd characters open their stop and stay text', async () => {
  const id = 'tec:Hâ_x (1)*+100% <b>';
  const name = '<img src=x onerror="globalThis.hacked=1"> & "Été"';
  const { stop, ...rest } = await fetch(`${API}/v1/stops/${encodeURIComponent((await aStop()).id)}`).then((response) => response.json());
  const answers = async (page) => {
    await system()(page);
    await page.route((url) => decodeURIComponent(url.pathname) === `/v1/stops/${id}`, (route) => route.fulfill({ json: { ...rest, stop: { ...stop, id, name } }, headers: { 'access-control-allow-origin': '*' } }));
  };
  const from = await open(`/stop/${encodeURIComponent(id)}`, answers);
  await button(from.page).click();
  const [[, link]] = await given(from.page);
  assert.match(new URL(link).pathname, /^\/stop\/[A-Za-z0-9%:-]+$/);
  await from.close();
  const to = await open(new URL(link).pathname, answers);
  await to.page.getByText(name).first().waitFor();
  assert.equal(await to.page.evaluate(() => globalThis.hacked), undefined);
  await to.close();
});

test('several alerts leave the departures on the screen of a phone', async () => {
  const { id } = await aStop();
  const path = `/v1/stops/${encodeURIComponent(id)}`;
  const detail = await fetch(API + path).then((response) => response.json());
  const alerts = [1, 2, 3, 4, 5].map((n) => ({ id: `tec:a${n}`, carrierId: 'tec', header: `Travaux ${n}`, description: '', effect: n === 2 ? 1 : 9, routeIds: [], stopIds: [id], periods: [{ start: n }], url: null }));
  const answers = (page) => page.route((url) => decodeURIComponent(url.pathname) === `/v1/stops/${id}`, (route) => route.fulfill({ json: { ...detail, alerts }, headers: { 'access-control-allow-origin': '*' } }));
  const { page, errors, close } = await open(`/stop/${id}`, answers, SIZES[0]);
  const fold = page.getByRole('button', { name: /^Arrêt non desservi\. Travaux 2\. et 4 autres$/ });
  await fold.waitFor();
  await page.waitForTimeout(800);
  const { y } = await page.getByText('Prochains passages').first().boundingBox();
  assert.ok(y + 60 < SIZES[0].viewport.height, `the departures start at ${y}`);
  assert.equal(await page.getByText('Travaux 1').count(), 0);
  await shot(page, 'share-alerts-390');
  assert.equal(await page.getByText('Travaux 2').count(), 1);
  await fold.click();
  const opened = page.getByRole('button', { name: 'Arrêt non desservi. 5 alertes' });
  await page.getByText('Travaux 5').waitFor();
  assert.equal(await opened.getAttribute('aria-expanded'), 'true');
  assert.deepEqual(errors, []);
  await close();
});

test('a shared link opens in the language of its reader', async () => {
  const { id, name } = await aStop();
  const { names } = await fetch(`${API}/v1/names?lang=nl`).then((response) => response.json());
  const { page, errors, close } = await open(`/stop/${id}`, system(), { ...SIZES[0], locale: 'nl-BE' });
  await page.getByText(names[name] ?? name).first().waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'nl-BE');
  await page.getByRole('button', { name: 'Deze halte delen' }).click();
  await page.getByText('Link gekopieerd. Plak hem in een bericht.').waitFor();
  const [[, link]] = await given(page);
  assert.ok(link.endsWith(`/stop/${id}`), 'no language in the link');
  await shot(page, 'share-nl-390');
  assert.deepEqual(errors, []);
  await close();
});
