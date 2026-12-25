/** Where each touch leads, and where the browser goes back to. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { API, anyVehicle, goTo, newPassword, open, register, until } from './support.mjs';

const NAMUR = { lat: 50.4669, lon: 4.8675 };
const SIZES = [
  { viewport: { width: 390, height: 844 } },
  { viewport: { width: 1440, height: 900 } },
];
const json = (path) => fetch(API + path).then((response) => response.json());
const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const pathOf = (page) => page.evaluate(() => location.pathname + location.search).catch(() => '');
const button = (page, name) => page.getByRole('button', { name }).filter({ visible: true }).first();
const close = (page) => button(page, /^Fermer$/).click();

async function arrives(page, wanted, what) {
  await until(async () => wanted.test(await pathOf(page)), what, 5_000).catch(() => assert.fail(`${what}: expected ${wanted}, got ${page.url()}`));
}

/** The browser goes back inside the app, to this address, and no address follows. */
async function backTo(page, wanted, what) {
  await page.goBack({ waitUntil: 'commit' });
  await arrives(page, wanted, `back, ${what}`);
  await page.waitForTimeout(200);
  await arrives(page, wanted, `back and still there, ${what}`);
}

/** A map near Namur, and what a reader already follows. */
const seeded = (follows = []) => (page) =>
  page.addInitScript(
    ([center, items]) => {
      if (localStorage.getItem('trajeo.preferences')) return;
      localStorage.setItem('trajeo.preferences', JSON.stringify({ welcomed: true, lastView: { center, zoom: 14 } }));
      const notify = { alerts: true, delayMinutes: 10, days: [1, 2, 3, 4, 5], from: null, to: null };
      localStorage.setItem('trajeo.follows', JSON.stringify({ items: items.map((item) => ({ ...item, notify, createdAt: 1, dirty: false })), removed: [], account: null }));
    },
    [NAMUR, follows],
  );

async function followed() {
  const vehicle = await anyVehicle();
  const { route } = await json(`/v1/routes/${encodeURIComponent(vehicle.routeId)}`);
  const { items } = await json(`/v1/stops?bbox=${NAMUR.lon - 0.02},${NAMUR.lat - 0.02},${NAMUR.lon + 0.02},${NAMUR.lat + 0.02}`);
  for (const stop of items) {
    const departures = await json(`/v1/stops/${encodeURIComponent(stop.id)}/departures?limit=3`);
    if (departures.items?.length) return { route, stop, departure: departures.items[0] };
  }
  assert.fail('no stop with departures in the mock');
}

for (const size of SIZES) {
  const wide = `${size.viewport.width} wide`;

  for (const start of ['/', '/following']) {
    test(`what is followed opens on the map and closes on the list, from ${start}, ${wide}`, async () => {
      const { route, stop } = await followed();
      const items = [{ kind: 'route', id: route.id, name: route.longName }, { kind: 'stop', id: stop.id, name: stop.name }];
      const { page, errors, close: end } = await open(start, seeded(items), size);
      await page.getByRole('tab', { name: 'Suivis' }).click();
      await arrives(page, /^\/following$/, 'the tab');
      const touches = [
        ['the line', button(page, new RegExp(escaped(route.longName))), /^\/line\//],
        ['the stop', button(page, new RegExp(`^${escaped(stop.name)}`)), /^\/stop\//],
        ['a departure', button(page, /^Ligne .*(min|maintenant|:\d\d)/), /^\/(vehicle|line)\//],
      ];
      for (const [what, target, wanted] of touches) {
        await target.click();
        await arrives(page, wanted, what);
        await backTo(page, /^\/following$/, what);
        await target.click();
        await arrives(page, wanted, `${what} again`);
        await close(page);
        await arrives(page, /^\/following$/, `${what}, closed`);
      }
      assert.deepEqual(errors, []);
      await end();
    });
  }

  test(`back stays in the app after a choice made on another page, ${wide}`, async () => {
    const { page, errors, close: end } = await open('/', seeded(), size);
    const search = async (text, name) => {
      await page.getByRole('search').click();
      await arrives(page, /^\/search/, 'the search');
      await page.getByRole('textbox').fill(text);
      await button(page, name).click();
    };
    await search('37', /Wavre \(Gare\) - Bierges/);
    await arrives(page, /^\/line\//, 'a line found');
    await backTo(page, /^\/$/, 'a line found');
    await search('gare', /^Arrêt|Gare/);
    await arrives(page, /^\/(stop|line)\//, 'a stop found');
    await backTo(page, /^\/$/, 'a stop found');
    await search('rue de fer 12 nam', /Rue de Fer 12/);
    await button(page, /^Aller ici$/).waitFor();
    await backTo(page, /^\/$/, 'an address found');
    await button(page, /^Aller ici$/).waitFor({ state: 'hidden' });

    await page.getByRole('tab', { name: 'Suivis' }).click();
    await button(page, /^Toutes les alertes/).click();
    await arrives(page, /^\/alerts/, 'the alerts');
    await button(page, /Déviation, ligne 31/).click();
    await arrives(page, /^\/alerts\/./, 'an alert');
    await button(page, /Ligne|31/).click();
    await arrives(page, /^\/line\//, 'a line of an alert');
    await backTo(page, /^\/following$/, 'a line of an alert');
    assert.equal(await page.locator('canvas.maplibregl-canvas').count(), 1, 'one map only');
    assert.deepEqual(errors, []);
    await end();
  });

  test(`a journey closes on the results, ${wide}`, async () => {
    const { page, errors, close: end } = await open('/trip', seeded(), size);
    for (const [side, text, name] of [[/^Point de départ/, 'rue de fer 12 nam', /Rue de Fer 12/], [/^Destination/, 'gare', /Gare/]]) {
      await button(page, side).click();
      await arrives(page, /^\/search/, 'the search');
      await page.getByRole('textbox').fill(text);
      await button(page, name).click();
      await arrives(page, /^\/trip$/, 'back on the form');
    }
    await button(page, /^Voir les trajets/).click();
    const result = button(page, /\d\d:\d\d – \d\d:\d\d/);
    await result.click();
    await arrives(page, /^\/itinerary$/, 'a journey');
    await close(page);
    await arrives(page, /^\/trip$/, 'the journey, closed');
    await result.click();
    await arrives(page, /^\/itinerary$/, 'the journey again');
    await backTo(page, /^\/trip$/, 'the journey');
    await result.waitFor();
    // The way forward, then closing: still the results.
    await page.goForward();
    await arrives(page, /^\/itinerary$/, 'the way forward');
    await close(page);
    await arrives(page, /^\/trip$/, 'the journey, closed after the way forward');
    await result.waitFor();
    // Nor does the map keep it.
    await page.getByRole('tab', { name: 'Carte' }).click();
    await arrives(page, /^\/$/, 'the map without the journey');
    assert.deepEqual(errors, []);
    await end();
  });
}

test('the way back of the app still works once the browser went back', async () => {
  const { page, close: end } = await open('/', seeded());
  for (let round = 0; round < 3; round++) {
    await page.getByRole('search').click();
    await arrives(page, /^\/search/, 'the search');
    await backTo(page, /^\/$/, 'the search');
  }
  await page.getByRole('search').click();
  await arrives(page, /^\/search/, 'the search');
  await button(page, /^Retour$/).click();
  await arrives(page, /^\/$/, 'the way back of the app');
  await page.waitForTimeout(300);
  await arrives(page, /^\/$/, 'the way back of the app, for good');
  await page.getByRole('search').click();
  await backTo(page, /^\/$/, 'the search, after both ways');
  await end();
});

/** Changes the account or the device, or leaves the page for a file; or is itself a way back. */
const NOT_A_WAY = /^retour$|^fermer$|^revenir|supprimer|déconnecter|exporter|télécharger|copier|localiser|autour de moi|retour au direct/i;

const ON_MAP = /^\/(line|stop|vehicle|zone|detour|choice|itinerary|past|film|traffic|report|body)(\/|\?|$)/;
const TAB = /^\/(trip|following)?$/;

/** Every button of a screen is touched; when it opens another address, the browser comes back from it. */
async function sweep(page, path) {
  const shown = page.locator('[role=button], [role=link], [role=search]').filter({ visible: true });
  const read = () => shown.evaluateAll((all) => all.map((item) => item.getAttribute('aria-label') || item.innerText));
  const start = page.url();
  await shown.first().waitFor();
  await page.waitForTimeout(1_200);
  const names = [...new Set(await read())].filter((name) => name && !NOT_A_WAY.test(name));
  let ways = 0;
  for (const name of names.slice(0, 40)) {
    const target = page.locator('[role=button], [role=link], [role=search]').filter({ visible: true });
    const index = (await read()).indexOf(name);
    if (index < 0) continue;
    const before = await pathOf(page);
    await target.nth(index).click({ timeout: 1_500 }).catch(() => {});
    await page.waitForTimeout(250);
    const now = await pathOf(page);
    // A period or a filter kept in the address of the same page is not another page.
    if (now.split('?')[0] === before.split('?')[0]) continue;
    ways++;
    if (process.env.E2E_WAYS) console.log(`${before} -> ${name.slice(0, 40).replaceAll('\n', ' ')} -> ${now}`);
    // The only map lies under the full pages: what one of them opens there closes it, and back leads to the tab below.
    const closed = ON_MAP.test(now) && !ON_MAP.test(before) && !TAB.test(before);
    const isBack = async () => (closed ? TAB.test(await pathOf(page)) : (await pathOf(page)) === before);
    await page.goBack({ waitUntil: 'commit' });
    await until(isBack, 'back', 3_000).catch(() => assert.fail(`${path}, « ${name} » opened ${now}, then back led to ${page.url()} and not ${closed ? 'a tab' : before}`));
    if (closed) return ways;
  }
  assert.ok(page.url().startsWith(new URL(start).origin));
  return ways;
}

test('back returns from whatever each screen opens', async () => {
  const { route, stop } = await followed();
  const items = [{ kind: 'route', id: route.id, name: route.longName }, { kind: 'stop', id: stop.id, name: stop.name }];
  const vehicle = await anyVehicle();
  const [alert] = (await json('/v1/alerts?state=active&limit=1')).items;
  const id = encodeURIComponent;
  const screens = [
    '/', '/trip', '/following', '/list', '/search', '/zone', '/past', '/detours', '/alerts', `/alerts/${id(alert.id)}`, `/line/${id(route.id)}`, `/stop/${id(stop.id)}`,
    `/vehicle/${vehicle.handle}`, '/network', '/network/data', '/network/statistics', '/learn', `/learn/line/${id(route.id)}`, '/tickets', '/profile', '/places', '/legal', '/developers', '/board',
  ];
  let ways = 0;
  const some = async () => {
    for (let path = screens.pop(); path; path = screens.pop()) {
      const { page, close: end } = await open(path, seeded(items), SIZES[1]);
      const found = await sweep(page, path);
      ways += found;
      await end();
    }
  };
  await Promise.all([some(), some(), some(), some()]);
  assert.ok(ways > 60, `only ${ways} ways found`);
});

test('back returns from whatever the screens of an account open', async () => {
  const { page, close: end } = await open('/profile', seeded());
  await register(page, 'ways@example.test', newPassword());
  let ways = 0;
  for (const path of ['/profile', '/account', '/board', '/board/places']) {
    // The session ends with its page: the address is changed without loading it again.
    await goTo(page, path);
    await arrives(page, new RegExp(`^${path}$`), path);
    ways += await sweep(page, path);
  }
  assert.ok(ways > 10, `only ${ways} ways found`);
  await end();
});

test('a page opened by its address leads to the map, and back stays in the app', async () => {
  const { page, errors, close: end } = await open('/detours', seeded());
  await button(page, /^Déviation observée/).click();
  await arrives(page, /^\/detour\//, 'a detour');
  await backTo(page, /^\/$/, 'the detour');
  assert.deepEqual(errors, []);
  await end();
});
