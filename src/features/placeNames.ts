import { api } from '@/api';
import { ApiError } from '@/api/client';
import type { Answer } from '@/api/client';
import { cachedList } from '@/features/cachedList';
import type { Language } from '@/i18n/language';
import { language, LANGUAGES } from '@/i18n/language';
import { setPlaceNames } from '@/i18n/names';
import type { PlaceNames } from '@/models/placeNames';

/** An older server has no such list: the names stay those of the operator. */
async function ask(code: Language, etag: string | null): Promise<Answer<PlaceNames | null>> {
  try {
    return await api.placeNames(code, etag);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return { status: 404, body: null, headers: new Headers() };
    throw error;
  }
}

const loaders = Object.fromEntries(
  LANGUAGES.map((code) => [
    code,
    cachedList<PlaceNames>(
      `trajeo.names.${code}`,
      (etag) => ask(code, etag),
      ({ names }) => {
        const list = new Map(Object.entries(names));
        // The person may have changed language again meanwhile.
        if (language() === code) setPlaceNames(list);
        known.set(code, list);
      },
    ),
  ]),
) as Record<Language, () => Promise<void>>;
const known = new Map<Language, Map<string, string>>();
const asked = new Set<Language>();

/** Names already read are used at once. Each list is asked for once: it changes with the timetables, not in a visit. */
export async function loadPlaceNames(): Promise<void> {
  const code = language();
  setPlaceNames(known.get(code) ?? new Map());
  if (asked.has(code)) return;
  await loaders[code]();
  asked.add(code);
}
