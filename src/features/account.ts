import { session, signOut } from '@/api/session';
import { disablePush } from '@/features/push';
import { markAllForSync } from '@/features/follows';
import { goBack } from '@/features/navigation';
import { preferences } from '@/features/preferences';

/** After a sign-in: the follows of this device are offered to the account. */
export function afterSignIn() {
  markAllForSync();
  preferences.set({ seenLevel: null });
  goBack('/profile');
}

/** The push token goes first: it needs the session. */
export async function signOutEverywhere() {
  if (session.get().status === 'signedIn') await disablePush();
  await signOut();
}

/** "24/05/1998" to "1998-05-24", null when the date does not exist. */
export function parseBirthDate(text: string): string | null {
  const match = /^(\d{1,2})[/.\- ](\d{1,2})[/.\- ](\d{4})$/.exec(text.trim());
  if (!match) return null;
  const [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  if (year < 1900 || date.getTime() > Date.now()) return null;
  return date.toISOString().slice(0, 10);
}
