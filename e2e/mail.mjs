import assert from 'node:assert/strict';
import { test } from 'node:test';
import { API, CORS, confirmAddress, goTo, lastLink, newPassword, open, register } from './support.mjs';

const secretOf = (path) => path.split('#')[1];
const kept = (page) => page.evaluate(() => JSON.stringify([location.href, history.state, { ...localStorage }, { ...sessionStorage }, document.cookie]));

/** From the page of sign-in, asks for a link. */
async function ask(page, email) {
  await page.getByRole('link', { name: 'Mot de passe oublié ?' }).or(page.getByRole('button', { name: 'Mot de passe oublié ?' })).click();
  await page.getByLabel('E-mail', { exact: true }).last().fill(email);
  await page.getByRole('button', { name: 'Envoyer le lien' }).click();
  await page.getByText(/Si un compte utilise/).waitFor();
}

test('a forgotten password is replaced with the link, which leaves the address and works once', async () => {
  const first = await open('/profile');
  await register(first.page, 'forgot@example.test', newPassword());
  await confirmAddress(first.page, 'forgot@example.test');
  await first.close();

  const { page, errors, requests, close } = await open('/account/sign-in');
  await ask(page, 'nobody@example.test');
  assert.equal(await lastLink('nobody@example.test', 'password'), undefined);
  await page.getByRole('button', { name: 'Essayer une autre adresse' }).click();
  await page.getByLabel('E-mail', { exact: true }).last().fill('forgot@example.test');
  await page.getByRole('button', { name: 'Envoyer le lien' }).click();
  await page.getByText(/Si un compte utilise forgot@/).waitFor();
  const path = await lastLink('forgot@example.test', 'password');
  await close();

  const opened = await open(path);
  const password = newPassword();
  await opened.page.getByLabel('Nouveau mot de passe', { exact: true }).fill(password);
  assert.ok(!(await kept(opened.page)).includes(secretOf(path)), 'the secret stays in the page');
  // Somebody finds the address in the history of this browser.
  const found = await open(path);
  await found.page.getByText(/Ce lien a déjà été ouvert/).waitFor();
  await found.page.getByRole('button', { name: 'Demander un nouveau lien' }).waitFor();
  assert.equal(await found.page.getByLabel('Nouveau mot de passe', { exact: true }).count(), 0);
  await found.close();
  await opened.page.getByRole('button', { name: 'Changer le mot de passe' }).click();
  await opened.page.getByText('forgot@example.test').first().waitFor();
  assert.ok(![...requests, ...opened.requests].some((url) => url.includes(secretOf(path))), 'in no address of a request');
  assert.deepEqual([...errors, ...opened.errors], []);
  await opened.close();

  const again = await open(path);
  await again.page.getByText(/Ce lien ne marche plus/).waitFor();
  await again.page.getByRole('button', { name: 'Demander un nouveau lien' }).click();
  await again.page.getByRole('button', { name: 'Envoyer le lien' }).waitFor();
  await again.close();
  const login = await fetch(`${API}/v1/auth/login`, { method: 'POST', body: JSON.stringify({ email: 'forgot@example.test', password }) });
  assert.equal(login.status, 200);
});

test('an address registered by somebody else is taken back', async () => {
  const other = await open('/profile');
  await register(other.page, 'mine@example.test', newPassword());
  const asking = await open('/account/sign-in');
  await ask(asking.page, 'mine@example.test');
  await asking.close();
  const own = await open(await lastLink('mine@example.test', 'password'));
  await own.page.getByText('Cette adresse n’a jamais été confirmée').waitFor();
  assert.equal(await own.page.getByLabel('Nouveau mot de passe').count(), 0);
  await own.page.getByRole('button', { name: 'Reprendre mon adresse' }).click();
  await own.page.getByText(/Votre adresse est libre/).waitFor();
  await goTo(own.page, '/profile');
  await register(own.page, 'mine@example.test', newPassword());
  await own.close();
  await other.close();
});

test('the link of an address asks for the account, then confirms it', async () => {
  const first = await open('/profile');
  const password = newPassword();
  await register(first.page, 'proof@example.test', password);
  await first.page.getByText('Gérer mon compte').click();
  await first.page.getByRole('button', { name: 'Renvoyer l’e-mail' }).click();
  await first.page.getByText(/E-mail envoyé/).waitFor();
  await first.close();
  const { page, errors, close } = await open(await lastLink('proof@example.test', 'address'));
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.getByLabel('E-mail', { exact: true }).fill('proof@example.test');
  await page.getByLabel('Mot de passe', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).last().click();
  await page.getByRole('button', { name: 'Confirmer mon adresse' }).click();
  await page.getByText('Adresse confirmée.').first().waitFor();
  assert.deepEqual(errors, []);
  await close();
});

test('a damaged link, and a server that sends nothing, are explained', async () => {
  const cut = await open('/account/reset#abc');
  await cut.page.getByText(/Il manque une partie du lien/).waitFor();
  await cut.close();
  const silent = await open('/account/forgotten', (page) =>
    page.route(`${API}/v1/config`, async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, json: { ...(await response.json()), mailEnabled: false }, headers: { ...response.headers(), ...CORS } });
    }),
  );
  await silent.page.getByText(/L’envoi d’e-mails n’est pas ouvert/).waitFor();
  assert.equal(await silent.page.getByRole('button', { name: 'Envoyer le lien' }).count(), 0);
  await silent.close();
});
