import assert from 'node:assert/strict';
import { test } from 'node:test';
import { API, CORS, open, until } from './support.mjs';

test('statistics are reached without an account and move from period to period', async () => {
  const { page, errors, text, close } = await open('/network');
  await page.getByRole('button', { name: /^Statistiques des réseaux/ }).click();
  await page.getByText('Données de démonstration').waitFor();
  await page.getByText('à l’heure', { exact: true }).first().waitFor();
  await page.getByRole('radio', { name: 'Année' }).click();
  await page.waitForURL(/period=\d{4}$/);
  const year = Number(new URL(page.url()).searchParams.get('period'));
  await page.getByRole('button', { name: `Période précédente : ${year - 1}` }).click();
  await page.waitForURL(new RegExp(`period=${year - 1}$`));
  await page.getByText('Mois par mois').first().waitFor();
  assert.match(await text(), /Comparer/);
  // The address holds the question.
  await page.reload();
  await page.getByRole('heading', { name: String(year - 1) }).waitFor();
  assert.deepEqual(errors, []);
  await close();
});

test('another year is laid over the charts, and read in the table', async () => {
  const { page, errors, close } = await open('/network/statistics?period=2026-10');
  await page.getByRole('button', { name: /^Octobre 2025/ }).click();
  await page.getByRole('button', { name: /^Octobre 2025.*superposée/ }).waitFor();
  await page.getByRole('button', { name: 'Voir en tableau' }).first().click();
  const table = page.getByRole('table').first();
  await until(async () => (await table.getByRole('columnheader').count()) === 3, 'a column for the other year');
  assert.equal(await table.getByRole('row').count(), 32);
  assert.deepEqual(errors, []);
  await close();
});

test('a line has its own statistics, and a filter stays in the address', async () => {
  const { page, close } = await open('/network/statistics?period=2026-10');
  await page.getByRole('button', { name: /^Filtrer/ }).click();
  await page.getByRole('button', { name: 'TEC', exact: true }).click();
  await page.waitForURL(/carrier=tec/);
  await page.getByRole('button', { name: /^Ligne .*TEC/ }).first().click();
  await page.waitForURL(/statistics\/tec.*period=2026-10/);
  await page.getByText('Comparer').last().waitFor();
  await close();
});

test('the first day has no figure, and says so', async () => {
  const { page, close } = await open('/network/statistics', (target) =>
    target.route(`${API}/v1/statistics/range`, (route) => route.fulfill({ json: { demo: false, from: null, to: null, collecting: true, latest: null, carriers: [] }, headers: CORS })),
  );
  await page.getByText('Les statistiques commencent aujourd’hui').waitFor();
  assert.equal(await page.getByRole('slider').count(), 0);
  await close();
});
