const rules = new Intl.PluralRules('nl');
const number = new Intl.NumberFormat('nl-BE');

export const plural = (count: number, one: string, other: string) => `${number.format(count)} ${rules.select(count) === 'one' ? one : other}`;

export const wait = (seconds: number) => (seconds < 60 ? plural(Math.ceil(seconds), 'seconde', 'seconden') : plural(Math.ceil(seconds / 60), 'minuut', 'minuten'));

/** Numbers rounded by the server to a multiple of 5. Null is fewer than 5, zero included. */
export const about = (count: number | null, one: string, other: string) => (count === null ? `minder dan 5 ${other}` : `ongeveer ${plural(count, one, other)}`);
