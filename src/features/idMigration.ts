import type { Route } from '@/models/route';
import { follows } from '@/features/follows';
import { learning, preferences } from '@/features/preferences';

/** Ids kept on the device before there were several carriers: the contract says that they belong to this one. */
const FIRST_CARRIER = 'tec:';

const renamed = (id: string) => (id.includes(':') ? id : FIRST_CARRIER + id);
const isOld = (id: string) => !id.includes(':');

/** The server renames what it holds. This does the same for the lines and stops kept on the device. */
export async function migrateStoredIds(routes: Route[]): Promise<void> {
  // An older server still speaks the old names.
  if (!routes.some((route) => route.id.startsWith(FIRST_CARRIER))) return;
  await Promise.all([follows.ready, learning.ready, preferences.ready]);
  const { items, removed } = follows.get();
  if (items.some(({ id }) => isOld(id)) || removed.some(isOldKey)) {
    follows.set({ items: items.map((item) => (isOld(item.id) ? { ...item, id: renamed(item.id) } : item)), removed: removed.map(renamedKey) });
  }
  const { discovered, taken } = learning.get();
  if ([...discovered, ...taken].some(isOld)) learning.set({ discovered: discovered.map(renamed), taken: taken.map(renamed) });
  const { recent } = preferences.get();
  if (recent.some(({ id }) => isOld(id))) preferences.set({ recent: recent.map((item) => ({ ...item, id: renamed(item.id) })) });
}

/** "route/H2133" */
const isOldKey = (key: string) => isOld(key.slice(key.indexOf('/') + 1));
function renamedKey(key: string): string {
  const cut = key.indexOf('/') + 1;
  return key.slice(0, cut) + renamed(key.slice(cut));
}
