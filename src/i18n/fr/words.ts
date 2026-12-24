const rules = new Intl.PluralRules('fr');
export const plural = (count: number, one: string, other: string) =>
  `${count.toLocaleString('fr-BE')} ${rules.select(count) === 'one' ? one : other}`;

export const wait = (seconds: number) => (seconds < 60 ? plural(Math.ceil(seconds), 'seconde', 'secondes') : plural(Math.ceil(seconds / 60), 'minute', 'minutes'));

/** Numbers rounded by the server to a multiple of 5. Null is fewer than 5, zero included. */
export const about = (count: number | null, one: string, other: string) => (count === null ? `moins de 5 ${other}` : `environ ${plural(count, one, other)}`);
