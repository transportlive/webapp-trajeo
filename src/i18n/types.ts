/**
 * The shape of a translation: the same keys, the same functions, lists of the same length, any words.
 * A text that exists in French only stops the build.
 */
export type Translated<T> = T extends string
  ? string
  : T extends (...args: infer A) => infer R
    ? (...args: A) => Translated<R>
    : T extends object
      ? { [K in keyof T]: Translated<T[K]> }
      : T;

/**
 * Texts found by a code of the server. The app may ask for a code that it does not know yet, and every
 * translation must still have all the known ones: a plain `Record<string, string>` would hide those missing.
 */
export const byKey = <K extends string | number, V extends string | [string, string]>(texts: Record<K, V>) => texts as Record<K, V> & Record<string, V>;
