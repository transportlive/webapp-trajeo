import { changePassword, forgetSession, signOut } from '@/api/session';
import { leavePush, push, registerAgain } from '@/features/push';
import { markAllForSync, releaseFollows } from '@/features/follows';
import { goBack, openInTabs } from '@/features/navigation';
import { preferences } from '@/features/preferences';

/** After a sign-in: the follows of this device are offered to the account. */
export function afterSignIn() {
  markAllForSync();
  preferences.set({ seenLevel: null });
  void registerAgain();
  goBack('/profile');
}

/** The page was opened by a link: there is no page to go back to. */
export function afterReset() {
  markAllForSync();
  preferences.set({ seenLevel: null });
  void registerAgain();
  openInTabs('/profile');
}

/** Never waits for the network: what the server must know is sent when it answers. */
export async function signOutHere() {
  await leavePush();
  await signOut();
}

export async function renewPassword(current: string, next: string) {
  await changePassword(current, next);
  void registerAgain();
}

/** After the account itself was deleted on the server. */
export async function forgetAccount() {
  await leavePush();
  push.set({ account: null });
  releaseFollows();
  await forgetSession();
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
