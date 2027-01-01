import type { Language } from '@/i18n/language';
import type { PlaceNames } from '@/models/placeNames';
import { query, requestAs } from './client';

export const namesApi = {
  /** Null body when the copy with this tag is still good. */
  placeNames: (lang: Language, etag: string | null) =>
    requestAs(`/v1/names${query({ lang })}`, (response) => response.json() as Promise<PlaceNames>, { headers: etag ? { 'If-None-Match': etag } : undefined }),
};
