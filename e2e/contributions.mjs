import assert from 'node:assert/strict';
import { test } from 'node:test';
import { API, newPassword, open, register } from './support.mjs';

test('a moderator reads a request and settles it', async () => {
  const { page, errors, close } = await open('/profile', undefined, { permissions: ['clipboard-read', 'clipboard-write'] });
  await register(page, 'moderator@example.test', newPassword());
  await page.getByText('3 nouvelles demandes').waitFor();
  await page.getByRole('button', { name: /^Demandes de participation/ }).click();
  // What a stranger typed stays text.
  await page.getByRole('button', { name: /exemple-robot/ }).click();
  await page.getByText(/<img src=x/).waitFor();
  assert.notEqual(await page.title(), 'broken');
  assert.equal(await page.locator('img[src="x"]').count(), 0);
  await page.getByRole('button', { name: 'Supprimer la demande' }).click();
  await page.getByRole('button', { name: 'Supprimer définitivement' }).click();
  await page.getByText('2 nouvelles demandes').last().waitFor();

  await page.getByRole('button', { name: /exemple-camille/ }).click();
  await page.getByRole('button', { name: 'Copier le pseudonyme' }).click();
  await page.getByText('Copié.').waitFor();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'exemple-camille');
  await page.context().route('https://github.com/**', (route) => route.fulfill({ body: 'stub' }));
  const [profile] = await Promise.all([page.context().waitForEvent('page'), page.getByRole('button', { name: 'Ouvrir le profil GitHub' }).click()]);
  await profile.waitForURL('https://github.com/exemple-camille');
  await profile.close();
  await page.getByRole('radio', { name: 'Acceptée' }).click();
  await page.getByText('Personne · Acceptée').waitFor();
  await page.getByLabel('Note de suivi', { exact: true }).fill('Accès en lecture');
  await page.getByRole('button', { name: 'Enregistrer la note' }).click();
  await page.getByText('Enregistré.').waitFor();
  await page.getByRole('button', { name: 'Retour' }).last().click();
  await page.getByText('1 nouvelle demande').last().waitFor();
  await page.getByRole('radio', { name: 'Acceptées' }).click();
  await page.getByRole('button', { name: /exemple-camille/ }).last().waitFor();
  assert.deepEqual(errors, []);
  await close();
});

test('someone else sees no trace of it, signed in or not', async () => {
  const { page, requests, text, close } = await open('/profile');
  await register(page, 'rider@example.test', newPassword());
  assert.doesNotMatch(await text(), /demandes? de participation|modérat/i);
  // The same person, now known, tries the address.
  for (const path of ['/moderation', '/moderation/demo-1']) {
    await page.goto(new URL(path, page.url()).href);
    await page.getByText('Cette page n’existe pas ou n’existe plus.').waitFor();
    assert.doesNotMatch(`${await page.title()} ${await text()}`, /demande|modérat/i);
  }
  await close();
  const other = await open('/moderation');
  await other.page.getByText('Cette page n’existe pas ou n’existe plus.').waitFor();
  assert.doesNotMatch(`${await other.page.title()} ${await other.text()}`, /demande|modérat/i);
  assert.ok(![...requests, ...other.requests].some((url) => url.startsWith(`${API}/v1/moderation`)));
  await other.close();
});
