import { language, locale } from './language';
import type { Language } from './language';

/** One formatter per language, made when it is first needed: they are slow to build. */
function perLanguage<F>(make: (locale: string) => F): () => F {
  const made: Partial<Record<Language, F>> = {};
  return () => (made[language()] ??= make(locale()));
}

/** Like `Intl.DateTimeFormat`, in the language of the app. */
export function dateFormat(options: Intl.DateTimeFormatOptions) {
  const get = perLanguage((name) => new Intl.DateTimeFormat(name, options));
  return { format: (date: Date | number) => get().format(date) };
}

/** Like `Intl.NumberFormat`, in the language of the app. */
export function numberFormat(options: Intl.NumberFormatOptions = {}) {
  const get = perLanguage((name) => new Intl.NumberFormat(name, options));
  return { format: (value: number) => get().format(value) };
}

const plainNumber = numberFormat();
/** 1234 to "1 234" in French, "1.234" in Dutch, "1,234" in English. */
export const formatNumber = (value: number) => plainNumber.format(value);

/** `text` is a formatted number: French alone leaves a space before the sign. */
export const percentOf = (text: string) => (language() === 'fr' ? `${text}\u00a0%` : `${text}%`);

/** What comes before a colon: a space that does not break in French, nothing elsewhere. */
export const colon = () => (language() === 'fr' ? '\u00a0:' : ':');

/** French says "1er février", which the formatter does not. */
export const ordinalDay = (text: string) => (language() === 'fr' ? text.replace(/(^|\s)1 (?=\p{L})/u, '$11er ') : text);

export const capital = (text: string) => text.charAt(0).toLocaleUpperCase(locale()) + text.slice(1);
export const uncapital = (text: string) => text.charAt(0).toLocaleLowerCase(locale()) + text.slice(1);

const textOrder = perLanguage((name) => new Intl.Collator(name));
const numberOrder = perLanguage((name) => new Intl.Collator(name, { numeric: true }));
export const compareTexts = (a: string, b: string) => textOrder().compare(a, b);
/** "9" before "10", "4" before "4a". */
export const compareNumbers = (a: string, b: string) => numberOrder().compare(a, b);
