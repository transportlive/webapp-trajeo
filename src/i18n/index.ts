import { download } from './download';
import { fr } from './fr';
import { learnPages as frLearnPages } from './fr/learnPages';
import { legalPages as frLegalPages } from './fr/legalPages';
import { setCurrentLanguage } from './language';
import type { Language } from './language';
import type { Translated } from './types';
import { typeset } from './typography';

/** Every language must have this shape. */
export type Strings = Translated<typeof fr>;

/** What one language brings. Dutch and English are files of their own, which a French reader never downloads. */
export interface Texts {
  strings: Strings;
  learnPages: typeof frLearnPages;
  legalPages: typeof frLegalPages;
}

const french = (): Texts => ({ strings: typeset(fr), learnPages: typeset(frLearnPages), legalPages: typeset(frLegalPages) });
const current = french();

/**
 * The texts of the app, in the language of the moment. The objects stay the same for ever and their content
 * changes: a component may keep `const texts = strings.map`, but never one text outside of a function.
 */
export const { strings, learnPages, legalPages } = current;

const isTree = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

function replaceAll(target: Record<string, unknown>, source: Record<string, unknown>) {
  if (Array.isArray(target)) target.length = (source as unknown as unknown[]).length;
  for (const [key, value] of Object.entries(source)) {
    if (isTree(value)) {
      // A copy: what comes from another language must not be changed by the next one.
      if (!isTree(target[key])) target[key] = Array.isArray(value) ? [] : {};
      replaceAll(target[key] as Record<string, unknown>, value);
    } else target[key] = value;
  }
}

const downloaded = new Map<Language, Texts>();

/** Gets the texts of a language, without using them yet. */
export async function prepareLanguage(language: Language): Promise<void> {
  if (!downloaded.has(language)) downloaded.set(language, language === 'fr' ? french() : await download[language]());
}

/** Every text from now on. The language must be ready; what is already drawn must be drawn again. */
export function applyLanguage(language: Language) {
  const texts = downloaded.get(language);
  if (!texts) throw new Error(`language not ready: ${language}`);
  replaceAll(current as unknown as Record<string, unknown>, texts as unknown as Record<string, unknown>);
  setCurrentLanguage(language);
}
