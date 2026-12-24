import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newPassword, open, register } from './support.mjs';

test('the documentation is open to everyone, from the open data', async () => {
  const { page, errors, close } = await open('/network/data');
  await page.getByText('API et agents IA').click();
  await page.getByText('POST /v1/plan').waitFor();
  await page.getByRole('radio', { name: 'Python' }).click();
  await page.getByText(/urllib\.request/).waitFor();
  await page.getByRole('radio', { name: 'Codex' }).click();
  await page.getByText(/bearer_token_env_var/).waitFor();
  assert.deepEqual(errors, []);
  await close();
});

test('a token is made, copied, shown once and revoked', async () => {
  const { page, errors, requests, close } = await open('/profile', undefined, { permissions: ['clipboard-read', 'clipboard-write'] });
  const password = newPassword();
  await register(page, 'developer@example.test', password);
  await page.getByText('Gérer mon compte').click();
  await page.getByText('API et agents IA').click();
  await page.getByRole('button', { name: 'Gérer mes jetons' }).click();
  await page.getByLabel('Nom du jeton', { exact: true }).fill('Essai');
  const field = page.getByLabel('Mot de passe actuel', { exact: true }).last();
  const create = page.getByRole('button', { name: 'Créer le jeton' });
  await field.fill('something-else');
  await create.click();
  await page.getByText('Mot de passe actuel incorrect.').waitFor();
  await field.fill(password);
  await create.click();
  const secret = page.getByText(/^nvb_[\w-]{43}$/);
  const token = await secret.innerText();
  await page.getByRole('button', { name: 'Copier le jeton' }).click();
  await page.getByText('Copié.').waitFor();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), token);
  const kept = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie, location.href, history.state]));
  assert.ok(!kept.includes('nvb_'));
  assert.ok(!requests.some((url) => url.includes('nvb_')));
  // Leaving the screen is enough to forget it.
  await page.getByRole('button', { name: 'Retour' }).last().click();
  await secret.waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Gérer mes jetons' }).click();
  await page.getByText(/^Commence par nvb_/).waitFor();
  assert.equal(await secret.count(), 0);
  await page.getByRole('button', { name: 'Révoquer « Essai »' }).click();
  await page.getByRole('button', { name: 'Révoquer', exact: true }).click();
  await page.getByText('Aucun jeton pour le moment.').waitFor();
  assert.deepEqual(errors, []);
  await close();
});
