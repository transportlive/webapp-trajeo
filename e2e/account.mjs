import assert from 'node:assert/strict';
import { test } from 'node:test';
import { API, CORS, newPassword, open, register } from './support.mjs';

test('an account leaves no secret in the browser', async () => {
  const { page, close } = await open('/profile');
  const password = newPassword();
  await register(page, 'e2e@example.test', password);
  const kept = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie]));
  assert.doesNotMatch(kept, /token|e2e@example\.test/i);
  assert.ok(!kept.includes(password));
  await close();
});

test('a password change keeps this session, and a deletion asks for the password', async () => {
  const { page, close } = await open('/profile');
  const [first, second] = [newPassword(), newPassword()];
  await register(page, 'change@example.test', first);
  await page.getByText('Gérer mon compte').click();
  const current = (index) => page.getByLabel('Mot de passe actuel', { exact: true }).nth(index);
  const save = page.getByRole('button', { name: 'Enregistrer' }).nth(2);
  await page.getByLabel('Nouveau mot de passe', { exact: true }).fill(second);
  await current(1).fill('something-else');
  await save.click();
  await page.getByText('Mot de passe actuel incorrect.').waitFor();
  await current(1).fill(first);
  await save.click();
  await page.getByText(/Mot de passe changé/).waitFor();
  await page.getByText('Supprimer mon compte').click();
  const confirm = page.getByRole('button', { name: 'Supprimer définitivement' });
  assert.equal(await confirm.isDisabled(), true);
  await current(2).fill(first);
  await confirm.click();
  await page.getByText('Mot de passe actuel incorrect.').waitFor();
  await current(2).fill(second);
  await confirm.click();
  await current(2).waitFor({ state: 'detached' });
  const login = await fetch(`${API}/v1/auth/login`, { method: 'POST', body: JSON.stringify({ email: 'change@example.test', password: second }) });
  assert.equal(login.status, 401);
  await close();
});

test('the dashboard is labelled as a demonstration and keeps a new order', async () => {
  const { page, close } = await open('/profile');
  await register(page, 'board@example.test', newPassword());
  await page.getByText('Mon tableau').first().click();
  await page.getByText(/^Données de démonstration. Ces chiffres sont fictifs/).waitFor();
  await page.getByRole('button', { name: 'Modifier' }).click();
  await page.getByText('Ajouter un bloc').first().waitFor();
  const saved = page.waitForRequest((request) => request.method() === 'PUT' && request.url().endsWith('/v1/me/dashboard'));
  await page.getByRole('button', { name: /Descendre/ }).first().click();
  assert.ok((await saved).postDataJSON().widgets.length > 1);
  await close();
});

test('signed out, the dashboard explains itself', async () => {
  const { page, close } = await open('/board');
  await page.getByText(/Le tableau demande un compte/).waitFor();
  await close();
});

test('an older server hides or explains what it does not know', async () => {
  const missing = (route) => route.fulfill({ status: 404, json: { error: { code: 'not_found', message: '' } }, headers: CORS });
  const old = async (target) => {
    await target.route(/\/v1\/(geocode|history\/zone|me\/(zones|commutes|dashboard)|reports\/body)/, missing);
  };
  const search = await open('/search', old);
  await search.page.getByRole('textbox').fill('gare');
  await search.page.getByText('Arrêts').first().waitFor();
  assert.equal(await search.page.getByText('Adresses et lieux').count(), 0);
  assert.deepEqual(search.errors, []);
  await search.close();
  const zone = await open('/zone', old);
  await zone.page.getByText(/ne propose pas encore/).first().waitFor();
  assert.deepEqual(zone.errors, []);
  await zone.close();
});
