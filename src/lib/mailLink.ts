import { randomBytes } from './device';
import { createStore } from './store';

/** Secrets of the e-mails look like this: anything else is a link cut while it was copied. */
const SECRET = /^[A-Za-z0-9_-]{43}$/;
const PAGES = /^\/account\/(reset|confirm)$/;

export const readMailSecret = (hash: string | undefined): string | null => {
  const text = (hash ?? '').replace(/^#/, '');
  return SECRET.test(text) ? text : null;
};

/** The secret of the link that opened each page, in memory only. */
export const mailSecrets = createStore<Record<string, string | null>>({});

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const keys = new Map<string, string>();

/**
 * What the page uses instead of the secret of an e-mail once it has opened the link: the browser wrote the
 * address, with its secret, in its history before the page ran, and no page can take it out of there. In
 * memory only, and the same for each question about one link.
 */
export function keyFor(secret: string): string {
  const known = keys.get(secret);
  if (known) return known;
  const key = Array.from(randomBytes(43), (byte) => LETTERS[byte % 64]).join('');
  keys.set(secret, key);
  return key;
}

/**
 * Takes the part after "#" out of the address, which no server receives: it must not stay in what a person
 * sees and copies. The history of the browser keeps it all the same: see `keyFor`.
 */
export function takeMailSecret() {
  if (typeof window === 'undefined' || !window.location?.hash || !PAGES.test(window.location.pathname)) return;
  const { pathname, hash } = window.location;
  mailSecrets.set({ [pathname]: readMailSecret(hash) });
  window.history.replaceState(window.history.state, '', pathname);
}

/** The router read the address before anything else, and writes it again once it has started: without the secret. */
export function keepSecretsOut(history: History = window.history) {
  const { replaceState } = history;
  history.replaceState = function (state: unknown, title: string, url?: string | URL | null) {
    const [path, hash] = String(url ?? '').split('#');
    replaceState.call(history, state, title, hash && PAGES.test(path) ? path : url);
  };
}
