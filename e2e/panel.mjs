import assert from 'node:assert/strict';
import { test } from 'node:test';
import { API, open, until } from './support.mjs';

const DESKTOP = { width: 1280, height: 800 };
const TABLET = { width: 860, height: 1100 };
const PHONE = { width: 390, height: 844 };
const SMALL_PHONE = { width: 320, height: 568 };

const byStop = async () => (await fetch(`${API}/v1/search?q=namur`).then((response) => response.json())).stops[0];
const prefs = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('trajeo.preferences')));
/** The map opens right on a stop, so that its middle can be pressed. */
const openAt = async (viewport, extra = {}, path = '/') => {
  const { lat, lon } = await byStop();
  const start = { welcomed: true, lastView: { center: { lat, lon }, zoom: 16 }, ...extra };
  return open(path, (page) => page.addInitScript((value) => localStorage.getItem('trajeo.preferences') ?? localStorage.setItem('trajeo.preferences', JSON.stringify(value)), start), { viewport });
};
const hide = (page) => page.getByRole('button', { name: 'Masquer le panneau' });
const show = (page) => page.getByRole('button', { name: 'Afficher le panneau' });
const field = (page) => page.getByText('Utiliser le centre de la carte');
const canvasBox = (page) => page.locator('canvas.maplibregl-canvas').boundingBox();

/** What floats on the map is all inside the window, and nothing covers anything else. */
async function checkLayout(page, { width, height }, toggle) {
  const parts = {
    toggle,
    card: page.getByRole('button', { name: /en direct|bus|véhicule|Chargement|circulation/i }).first(),
    controls: page.getByRole('button', { name: 'Calques' }).locator('..'),
    attribution: page.getByRole('link', { name: /Sources|données/i }).last(),
  };
  const boxes = {};
  for (const [name, part] of Object.entries(parts)) {
    boxes[name] = await part.boundingBox();
    assert.ok(boxes[name], `${name} is not shown at ${width}x${height}`);
  }
  assert.ok(boxes.toggle.width >= 44 && boxes.toggle.height >= 44);
  const entries = Object.entries(boxes);
  for (const [index, [name, box]] of entries.entries()) {
    assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height, `${name} leaves the window`);
    for (const [other, next] of entries.slice(index + 1)) {
      const apart = box.x + box.width <= next.x || next.x + next.width <= box.x || box.y + box.height <= next.y || next.y + next.height <= box.y;
      assert.ok(apart, `${name} and ${other} overlap at ${width}x${height}`);
    }
  }
}

/** The part of the page that scrolls in the panel or the sheet, whatever it holds. */
async function contentOf(page) {
  const content = await field(page).evaluateHandle((element) => {
    let part = element;
    while (part && !/auto|scroll/.test(getComputedStyle(part).overflowY)) part = part.parentElement;
    return part;
  });
  assert.ok(await content.evaluate((part) => part?.querySelectorAll('[tabindex="0"], button, a[href]').length > 2), 'the panel holds nothing to press');
  return content;
}

/** The keyboard goes through the whole page without entering the hidden content. */
async function checkUnreachable(page, content) {
  assert.ok(await content.evaluate((part) => part.isConnected));
  let reached = 0;
  for (let i = 0; i < 25; i += 1) {
    await page.keyboard.press('Tab');
    const [inside, somewhere] = await content.evaluate((part) => [part.contains(document.activeElement), document.activeElement !== document.body]);
    assert.equal(inside, false, 'the hidden content takes the focus');
    reached += Number(somewhere);
  }
  assert.ok(reached > 5, 'the keyboard went nowhere');
}

for (const viewport of [DESKTOP, TABLET]) {
  test(`the panel can be hidden for a larger map, ${viewport.width} wide`, async () => {
    const { page, errors, close } = await openAt(viewport);
    await field(page).waitFor();
    await page.locator('canvas.maplibregl-canvas').waitFor();
    await checkLayout(page, viewport, hide(page));
    const content = await contentOf(page);
    const before = await canvasBox(page);
    const { lastView } = await prefs(page);
    assert.equal(await hide(page).getAttribute('aria-expanded'), 'true');
    await hide(page).focus();
    await page.keyboard.press('Enter');
    await until(async () => (await canvasBox(page)).width === before.width + 380, 'the map takes the room');
    await field(page).waitFor({ state: 'hidden' });
    assert.equal(await show(page).getAttribute('aria-expanded'), 'false');
    assert.ok(await show(page).evaluate((button) => button === document.activeElement), 'the focus stays on the button');
    await checkLayout(page, viewport, show(page));
    assert.ok(await page.getByRole('tab', { name: 'Carte' }).isVisible());
    await page.waitForTimeout(500);
    const after = (await prefs(page)).lastView;
    assert.ok(Math.abs(after.center.lat - lastView.center.lat) < 1e-4 && Math.abs(after.center.lon - lastView.center.lon) < 1e-4, 'the centre moved');
    await checkUnreachable(page, content);

    // Remembered, and the search is one button away.
    await page.reload();
    await show(page).waitFor();
    assert.equal(await field(page).isVisible(), false);
    await page.getByRole('button', { name: /arrêt|ligne|adresse/i }).first().click();
    await page.waitForURL(/\/search/);
    assert.ok(await page.getByRole('textbox').first().evaluate((input) => input === document.activeElement));
    await page.goBack();
    await show(page).click();
    await field(page).waitFor();
    assert.equal((await prefs(page)).panelHidden, false);
    assert.deepEqual(errors, []);
    await close();
  });
}

test('the hidden panel asks nothing, and comes back up to date', async () => {
  const { page, requests, close } = await openAt(DESKTOP, { panelHidden: true });
  await show(page).waitFor();
  const departures = () => requests.filter((url) => /departures/.test(url)).length;
  const box = await canvasBox(page);
  const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.mouse.move(middle.x + 100, middle.y);
  await page.mouse.down();
  await page.mouse.move(middle.x - 200, middle.y, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(1_500);
  assert.equal(departures(), 0);
  await show(page).click();
  await until(() => departures() > 0, 'the stops around the centre');
  await close();
});

for (const viewport of [DESKTOP, PHONE]) {
  test(`what is touched on the bare map opens, then leaves it bare again, ${viewport.width} wide`, async () => {
    const { page, close } = await openAt(viewport, { panelHidden: true });
    await show(page).waitFor();
    await page.locator('canvas.maplibregl-canvas').waitFor();
    const box = await canvasBox(page);
    await until(async () => {
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      return hide(page).waitFor({ timeout: 1_500 }).then(() => true, () => false);
    }, 'the panel comes with its content');
    await page.getByRole('button', { name: 'Fermer' }).first().click();
    await show(page).waitFor();
    assert.equal((await prefs(page)).panelHidden, true);
    await close();
  });
}

test('the sheet of a phone goes down to its handle, by button, keyboard or finger', async () => {
  for (const viewport of [PHONE, SMALL_PHONE]) {
    const { page, close } = await openAt(viewport);
    const handle = page.getByRole('slider', { name: 'Fiche' });
    await handle.waitFor();
    await checkLayout(page, viewport, hide(page));
    const content = await contentOf(page);
    // The focus goes to what is below the edge of the screen: the map and the sheet must not scroll with it.
    const place = async () => (await handle.boundingBox()).y;
    const settled = async () => {
      let last;
      await until(async () => last === (last = await place()), 'the sheet comes to rest');
      return last;
    };
    const low = await settled();
    await page.getByRole('button', { name: /^Utiliser le centre de la carte/ }).focus();
    assert.equal(await settled(), low, 'the whole screen scrolled');
    await hide(page).click();
    await field(page).waitFor({ state: 'hidden' });
    const bar = await page.getByRole('tablist').boundingBox();
    await until(async () => bar.y - (await handle.boundingBox()).y < 40, 'only the handle is left');
    await checkLayout(page, viewport, show(page));
    await checkUnreachable(page, content);
    await handle.press('ArrowUp');
    await hide(page).waitFor();
    await page.waitForTimeout(600);
    const from = await handle.boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + 14);
    await page.mouse.down();
    await page.mouse.move(from.x + from.width / 2, bar.y - 10, { steps: 12 });
    await page.waitForTimeout(100);
    await page.mouse.up();
    await show(page).waitFor();
    assert.equal((await prefs(page)).panelHidden, true);
    await close();
  }
});
