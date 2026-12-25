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

/**
 * Takes the part after "#" out of the address, which no server receives: it must not stay in the history
 * of the browser either, nor in what a person copies.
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
