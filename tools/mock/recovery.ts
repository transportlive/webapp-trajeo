import { randomBytes } from 'node:crypto';
import type { Account } from './accounts.ts';
import { accountByEmail, freeAddress, replacePassword, requireAccount } from './accounts.ts';
import type { Answer, Call } from './http.ts';
import { Failure, jsonOf } from './http.ts';
import { MAIL, now } from './settings.ts';

type Purpose = 'password' | 'address';
interface Mail {
  to: string;
  purpose: Purpose;
  /** What the e-mail would hold: page and secret. */
  path: string;
}

const links = new Map<string, { account: Account; purpose: Purpose; until: number; key?: string }>();
/** Nothing is sent: `GET /mock/mails` shows what would be. */
const mails: Mail[] = [];

export function sendLink(account: Account, purpose: Purpose) {
  if (!MAIL) return;
  const secret = randomBytes(32).toString('base64url');
  links.set(secret, { account, purpose, until: now() + (purpose === 'password' ? 1_800 : 86_400) });
  mails.push({ to: account.user.email, purpose, path: `/account/${purpose === 'password' ? 'reset' : 'confirm'}#${secret}` });
}

/** Of a password: once opened, only the key of the page works. */
function linkOf(token: unknown, purpose: Purpose) {
  const link = purpose === 'password' ? [...links.values()].find(({ key }) => key !== undefined && key === token) : links.get(String(token));
  if (!link || link.purpose !== purpose || link.until < now()) throw new Failure(404, 'link_expired');
  return link.account;
}

function openLink({ token, key }: { token?: unknown; key?: unknown }) {
  const link = links.get(String(token));
  if (!link || link.purpose !== 'password' || link.until < now()) throw new Failure(404, 'link_expired');
  if (!/^[\w-]{43}$/.test(String(key)) || key === token) throw new Failure(400, 'bad_request');
  if (link.key !== undefined && link.key !== key) throw new Failure(409, 'link_opened');
  link.key = String(key);
  return link.account;
}

function forget(account: Account) {
  for (const [secret, link] of links) if (link.account === account) links.delete(secret);
}

const isTheirs = (account: Account, device: unknown) => account.user.emailVerified || account.knownDevices.has(String(device));

export async function recoveryRoutes({ request, key }: Call): Promise<Answer | undefined> {
  const device = request.headers['x-device-id'];
  switch (key) {
    case 'GET /mock/mails':
      return { json: mails };
    case 'POST /v1/auth/password/forgotten': {
      if (!MAIL) throw new Failure(404, 'feature_disabled');
      const account = accountByEmail((await jsonOf(request)).email);
      if (account) sendLink(account, 'password');
      return { status: 202 };
    }
    case 'POST /v1/auth/password/link':
      return { json: { gives: isTheirs(openLink(await jsonOf(request)), device) ? 'password' : 'address' } };
    case 'POST /v1/auth/password/reset': {
      const { token, newPassword } = await jsonOf(request);
      const account = linkOf(token, 'password');
      if (!isTheirs(account, device)) throw new Failure(409, 'address_unproven');
      if (String(newPassword ?? '').length < 10) throw new Failure(400, 'weak_password');
      forget(account);
      account.user.emailVerified = true;
      return { json: replacePassword(account, newPassword) };
    }
    case 'POST /v1/auth/password/take-back': {
      const account = linkOf((await jsonOf(request)).token, 'password');
      forget(account);
      freeAddress(account);
      return { status: 204 };
    }
    case 'POST /v1/me/email/send': {
      const account = requireAccount(request);
      if (!MAIL) throw new Failure(404, 'feature_disabled');
      if (account.user.emailVerified) throw new Failure(409, 'already_verified');
      sendLink(account, 'address');
      return { status: 202 };
    }
    case 'POST /v1/me/email/verify': {
      const account = requireAccount(request);
      if (linkOf((await jsonOf(request)).token, 'address') !== account) throw new Failure(404, 'link_expired');
      forget(account);
      account.user.emailVerified = true;
      return { json: account.user };
    }
  }
  return undefined;
}
