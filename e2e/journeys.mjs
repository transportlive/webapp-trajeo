/** A journey shared by its link, found again by someone else, and put on paper. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { open } from './support.mjs';

const shot = (page, name) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
const system = (page) =>
  page.addInitScript(() => {
    globalThis.given = [];
    globalThis.printed = 0;
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (value) => void globalThis.given.push(value) } });
    window.print = () => void (globalThis.printed += 1);
  });
const AT = Math.floor(Date.now() / 1000) + 600;
const HASH = `#from=50.46900%2C4.86200%2CNamur%20gare&to=50.46100%2C4.87000%2C&at=${AT}&walk=1000&by=&lines=&first=`;

test('a journey is found by its link, shared again and printed', async () => {
  const { page, errors, close } = await open(`/itinerary${HASH}`, system, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const asked = [];
  page.on('request', (request) => asked.push(request.url()));
  const share = page.getByRole('button', { name: 'Partager ce trajet' });
  await share.waitFor();
  // Said before the link leaves.
  await page.getByText(/Le lien contient le départ/).waitFor();
  await shot(page, 'journey-390');
  await share.click();
  await page.getByText('Lien copié. Collez-le dans un message.').waitFor();
  const [link] = await page.evaluate(() => globalThis.given);
  assert.match(link, /\/itinerary#from=50%2E46900%2C4%2E86200%2CNamur%20gare&to=/);
  // Made from the journey that was found: this time the link leads to the very same one.
  await page.getByText(/horaires ont changé/).waitFor();

  await page.getByRole('button', { name: 'Imprimer' }).click();
  assert.equal(await page.evaluate(() => globalThis.printed), 1);
  await page.emulateMedia({ media: 'print' });
  const paper = page.locator('#print-sheet');
  assert.match(await paper.innerText(), /Namur gare → Point d’arrivée/);
  assert.equal(await page.locator('#root').isVisible(), false);
  await shot(page, 'journey-paper');
  await page.emulateMedia({ media: 'screen' });
  assert.equal(await paper.isVisible(), false);
  assert.ok(asked.every((url) => !url.includes('50.469')), 'a place was sent in an address');
  assert.deepEqual(errors, []);
  await close();

  const other = await open(new URL(link).pathname + new URL(link).hash, system);
  await other.page.getByRole('button', { name: 'Partager ce trajet' }).waitFor();
  assert.equal(await other.page.getByText(/horaires ont changé/).count(), 0);
  let searches = 0;
  other.page.on('request', (request) => (searches += Number(request.url().endsWith('/v1/plan') && request.method() === 'POST')));
  // The search is ready with the same places.
  await other.page.getByRole('tab', { name: 'Trajet' }).click();
  await other.page.locator(':visible', { hasText: 'Namur gare' }).first().waitFor();
  await other.page.getByRole('tab', { name: 'Carte' }).click();
  await other.page.getByRole('button', { name: 'Partager ce trajet' }).waitFor();
  assert.equal(searches, 0);
  await other.close();
});

test('a journey that is no longer possible says so, and a broken link offers a search', async () => {
  const none = await open(`/itinerary${HASH}`, (page) => page.route('**/v1/plan', (route) => route.fulfill({ json: { feedTime: AT, itineraries: [], walkingApproximate: true, ranking: 'earliestArrival' }, headers: { 'Access-Control-Allow-Origin': '*' } })));
  await none.page.getByText(/n’est plus possible/).waitFor();
  await none.page.getByRole('button', { name: 'Chercher un autre trajet' }).click();
  await none.page.getByText('Namur gare').first().waitFor();
  await none.close();
  const broken = await open('/itinerary#from=nowhere');
  await broken.page.getByText(/n’est plus en mémoire/).waitFor();
  await broken.close();
});
