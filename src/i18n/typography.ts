/** French puts a space before these signs, and inside the quotation marks: a line must not start with them. */
export const noBreak = (text: string) => text.replace(/ (?=[:;?!»%€])/g, '\u00a0').replace(/« /g, '«\u00a0');

/** The same for all the texts of an object, those that its functions build included. */
export function typeset<T>(value: T): T {
  if (typeof value === 'string') return noBreak(value) as T;
  if (typeof value === 'function') return ((...args: unknown[]) => typeset(value(...args))) as T;
  if (Array.isArray(value)) return value.map(typeset) as T;
  if (value && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, typeset(item)])) as T;
  }
  return value;
}
