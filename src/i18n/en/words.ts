const rules = new Intl.PluralRules('en');
const number = new Intl.NumberFormat('en-GB');

export const plural = (count: number, one: string, other: string) => `${number.format(count)} ${rules.select(count) === 'one' ? one : other}`;

export const wait = (seconds: number) => (seconds < 60 ? plural(Math.ceil(seconds), 'second', 'seconds') : plural(Math.ceil(seconds / 60), 'minute', 'minutes'));

/** Numbers rounded by the server to a multiple of 5. Null is fewer than 5, zero included. */
export const about = (count: number | null, one: string, other: string) => (count === null ? `fewer than 5 ${other}` : `about ${plural(count, one, other)}`);
