import assert from 'node:assert/strict';
import { test } from 'node:test';
import { API, confirmAddress, goTo, newPassword, open, register } from './support.mjs';

const MISSING = 'Cette page n’existe pas ou n’existe plus.';

test('an administration asks, an admin decides, a watch is made, then the account is suspended', async () => {
  const person = await open('/profile');
  const { page } = person;
  await register(page, 'town@example.test', newPassword());
  await goTo(page, '/account/kind');
  await page.getByText(/Confirmez d’abord l’adresse/).waitFor();
  await confirmAddress(page, 'town@example.test');
  await goTo(page, '/account/kind');
  const field = (name) => page.getByLabel(name, { exact: true });
  await field('Organisation').fill('Ville de Test');
  await field('Votre fonction').fill('Mobilité');
  await field('Adresse e-mail professionnelle').fill('bureau@ville.test');
  await field('À quoi serviront les écrans ?').fill('<img src=x onerror="document.title=1">');
  await page.getByRole('button', { name: 'Envoyer la demande' }).click();
  await page.getByText('Demande en attente').waitFor();
  await goTo(page, '/boards');
  await page.getByText(/réservés aux comptes/).waitFor();

  const boss = await open('/profile');
  const admin = boss.page;
  const password = newPassword();
  await register(admin, 'admin@example.test', password);
  await admin.getByText('1 demande en attente').waitFor();
  await admin.getByRole('button', { name: /^Administration de l’app/ }).click();
  await admin.getByRole('button', { name: /^Demandes d’administrations/ }).click();
  await admin.getByText(/<img src=x/).waitFor();
  assert.equal(await admin.locator('img[src="x"]').count(), 0);
  await admin.getByRole('button', { name: 'Accepter' }).click();
  await admin.getByLabel('Votre mot de passe', { exact: true }).fill(password);
  await admin.getByRole('button', { name: 'Accepter la demande' }).click();
  await admin.getByText('Aucune demande ici.').waitFor();

  await goTo(page, '/account/kind');
  await page.getByText('Compte administration').first().waitFor();
  await page.getByRole('button', { name: /^Mes écrans/ }).click();
  await page.getByRole('button', { name: 'Nouvelle vigie' }).click();
  await page.getByLabel('Nom de l’écran', { exact: true }).fill('Vigie');
  await page.getByRole('button', { name: /^TEC/ }).or(page.getByRole('checkbox', { name: /^TEC/ })).first().click();
  await page.getByText('Véhicules en service', { exact: true }).last().waitFor();
  await page.getByRole('button', { name: 'Créer l’écran' }).click();
  await page.getByRole('button', { name: 'Créer le lien' }).waitFor();

  await goTo(admin, '/admin/statistics');
  await admin.getByText('Nouveaux comptes par jour').waitFor();
  await admin.getByText('38 sur 45').waitFor();
  await admin.getByText(/presque épuisée/).waitFor();
  await goTo(admin, '/admin/accounts');
  await admin.getByRole('button', { name: /to\*\*\*@example\.test/ }).click();
  await admin.getByRole('button', { name: 'Suspendre' }).click();
  await admin.getByLabel('Motif', { exact: true }).fill('Essai');
  await admin.getByLabel('Votre mot de passe', { exact: true }).fill(password);
  await admin.getByRole('button', { name: 'Confirmer' }).click();
  await admin.getByText(/^Suspendu depuis le/).waitFor();
  await admin.getByText('town@example.test', { exact: true }).waitFor();
  // What an admin asks for goes in no address.
  assert.ok(!boss.requests.some((url) => /example\.test|ville\.test/.test(url)));
  await goTo(admin, '/admin/log');
  await admin.getByText(/: suspendu$/).waitFor();
  await admin.getByText(/: demande acceptée$/).waitFor();

  await goTo(page, '/boards');
  await page.getByRole('button', { name: 'Se connecter' }).waitFor();
  await goTo(admin, '/admin/accounts');
  await admin.getByRole('button', { name: /to\*\*\*@example\.test/ }).click();
  await admin.getByRole('button', { name: 'Réactiver' }).click();
  await admin.getByLabel('Votre mot de passe', { exact: true }).fill(password);
  await admin.getByRole('button', { name: 'Confirmer' }).click();
  await admin.getByRole('button', { name: 'Suspendre' }).waitFor();
  assert.deepEqual([...person.errors, ...boss.errors], []);
  await person.close();
  await boss.close();
});

test('the admin pages do not exist for the others', async () => {
  const { page, requests, text, close } = await open('/profile');
  await register(page, 'curious@example.test', newPassword());
  assert.doesNotMatch(await text(), /Administration de l’app|Mes écrans/);
  for (const path of ['/admin', '/admin/accounts', '/admin/requests', '/admin/statistics', '/admin/log', '/admin/accounts/x']) {
    await goTo(page, path);
    await page.getByText(MISSING).last().waitFor();
  }
  assert.ok(!requests.some((url) => url.startsWith(`${API}/v1/admin`)));
  await close();
});
