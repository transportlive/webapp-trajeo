import { endedTokens } from '@/lib/secureToken';
import { isTemporary, request } from './client';
import { keepTrying } from './keepTrying';

/** More than one only when several accounts were left without a network. */
const MAX_KEPT = 5;

async function read(): Promise<string[]> {
  try {
    return JSON.parse((await endedTokens.read()) ?? '[]') as string[];
  } catch {
    return [];
  }
}

/** One change at a time: each one reads the list, then writes it. */
let last: Promise<unknown> = Promise.resolve();
function change(next: (tokens: string[]) => string[]): Promise<void> {
  const done = last.then(async () => {
    const tokens = next(await read());
    await (tokens.length ? endedTokens.write(JSON.stringify(tokens.slice(-MAX_KEPT))) : endedTokens.clear());
  });
  last = done.catch(() => {});
  return done;
}

async function sendAll() {
  await last;
  for (let [refreshToken] = await read(); refreshToken; [refreshToken] = await read()) {
    try {
      await request('/v1/auth/logout', { method: 'POST', body: { refreshToken } });
    } catch (error) {
      if (isTemporary(error)) throw error;
      // Refused: the server does not know this session any more.
    }
    await change((tokens) => tokens.filter((token) => token !== refreshToken));
  }
}

let sending: Promise<void> | null = null;

/** The server also removes the phone of each session from its notifications. Rejects when some are left. */
export function sendEndedSessions(): Promise<void> {
  sending ??= sendAll().finally(() => {
    sending = null;
  });
  return sending;
}

/** Keeps a session that ended on this device until the server knows it, now or at a later launch. */
export async function rememberEnded(refreshToken: string) {
  await change((tokens) => [...tokens.filter((token) => token !== refreshToken), refreshToken]);
  keepTrying(sendEndedSessions);
}
