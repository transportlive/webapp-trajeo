/** Which language the app speaks. Nothing here knows the texts: see `index.ts`. */
export type Language = 'fr' | 'nl' | 'en';

export const LANGUAGES: Language[] = ['fr', 'nl', 'en'];
/** Each language in its own words: people look for theirs. */
export const LANGUAGE_NAMES: Record<Language, string> = { fr: 'Français', nl: 'Nederlands', en: 'English' };
const LOCALES: Record<Language, string> = { fr: 'fr-BE', nl: 'nl-BE', en: 'en-GB' };

let current: Language = 'fr';

export const language = () => current;
/** For dates, numbers and sorting. */
export const locale = () => LOCALES[current];

export function setCurrentLanguage(next: Language) {
  current = next;
}

/** "nl", "nl-BE" and "NL_be" are Dutch. Null for a language that the app does not have. */
export function parseLanguage(text: unknown): Language | null {
  const code = typeof text === 'string' ? text.trim().slice(0, 2).toLowerCase() : '';
  const rest = typeof text === 'string' ? text.trim().slice(2, 3) : '';
  return rest === '' || rest === '-' || rest === '_' ? (LANGUAGES.find((known) => known === code) ?? null) : null;
}

/** The first language of the list that the app has. French otherwise. */
export const pickLanguage = (wanted: readonly unknown[]): Language => {
  for (const text of wanted) {
    const found = parseLanguage(text);
    if (found) return found;
  }
  return 'fr';
};
